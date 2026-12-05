/**
 * Preview and apply one-step child-to-parent memory merges for SQLite lineage.
 *
 * Preview is the default and never writes files or calls a mutating bot
 * endpoint. It filters the child's net-new memory entries (excluding the
 * inherited snapshot stored in SQLite and everything the parent already has)
 * and drafts a conclusion brief through the host model when one is available.
 *
 * Apply is restricted to the direct parent. It writes only the selected
 * net-new entries through the host's memory-add operation, silently deposits
 * the formatted hand-off in an independent parent memory topic (capped at
 * 16000 characters), optionally posts into the parent chat to wake its bot,
 * and marks the SQLite edge merged.
 *
 * `action: 'archive-child'` deletes a child room only after its edge is marked
 * merged, so an active branch can never be removed by mistake.
 *
 * @module dsbot-group-tree/merge
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getEdge, markMerged } from './db.js'
import { draftMergeBrief } from './brief.js'
import { DERIVED_NAME, PARENT_SUMMARY_NAME } from './fork.js'
import { isAnyHostAbsolutePath } from '../shared/abs-path.js'

/** Hard ceiling for one hand-off topic file, in Unicode code points. */
export const HANDOFF_MAX = 16000
export const ARCHIVE_ACTION = 'archive-child'

const META = /\s*\[([A-Za-z][\w-]*:[^\];]*(?:;\s*[A-Za-z][\w-]*:[^\];]*)*)\]\s*$/
const BULLET = /^\s*[-*]\s+(.*)$/
const HEADING = /^#{1,6}\s/
const INDEX = /^##\s+index\s*$/i
const HANDOFF_FILE_RE = /^汇回简报-.+\.md$/

/** Normalize entries consistently for comparison and de-duplication. */
export function normalizeEntry(text) {
  const raw = String(text ?? '')
  const m = BULLET.exec(raw)
  const t = m ? m[1] : raw
  return t.replace(META, '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
}

const stripMeta = text => String(text ?? '').replace(META, '').trim()
const squash = value => String(value ?? '').replace(/\s+/g, ' ').trim()

export class MergeError extends Error {
  constructor(message, code = 'dsbot-group-tree/merge-error') {
    super(message)
    this.name = 'MergeError'
    this.code = code
  }
}

const resolveMemoryRoot = options => {
  const root = options?.memoryRoot
  if (typeof root !== 'string' || root.trim() === '' || !isAnyHostAbsolutePath(root)) {
    throw new MergeError(
      'memoryRoot 未注入：需要宿主 profileContext.home 派生的绝对路径',
      'dsbot-group-tree/memory-root-required',
    )
  }
  return root
}

const resolveDbPath = options => {
  const dbPath = options?.dbPath
  if (typeof dbPath !== 'string' || dbPath.trim() === '' || !isAnyHostAbsolutePath(dbPath)) {
    throw new MergeError('dbPath 未注入：需要宿主 profileContext.home 派生的绝对路径', 'dsbot-group-tree/db-path-required')
  }
  return dbPath
}

const localIso = when => {
  const offset = -when.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const abs = Math.abs(offset)
  const pad = n => String(n).padStart(2, '0')
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}` +
    `T${pad(when.getHours())}:${pad(when.getMinutes())}:${pad(when.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

const safeSegment = (value, label) => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_$.-]+$/.test(value)) {
    throw new MergeError(`非法 ${label}：${JSON.stringify(value)}`, 'dsbot-group-tree/merge-preflight')
  }
  return value
}

/** Read memory bullets outside the index section, keeping display text clean. */
const entriesOf = text => {
  const out = []
  let inIndex = false
  for (const line of String(text ?? '').split('\n')) {
    if (HEADING.test(line)) { inIndex = INDEX.test(line); continue }
    if (inIndex) continue
    const m = BULLET.exec(line)
    if (!m) continue
    const normalized = normalizeEntry(m[1])
    if (!normalized) continue
    const display = stripMeta(m[1])
    if (!display) continue
    out.push({ text: display, normalized })
  }
  return out
}

/**
 * Generated files are not memory topics: the parent-memory copy is inherited
 * material and hand-off briefs are prose, so neither should re-enter the diff.
 */
const isGeneratedMemoryFile = name =>
  name === DERIVED_NAME || name === PARENT_SUMMARY_NAME || HANDOFF_FILE_RE.test(name)

const readEntries = async dir => {
  const names = await readdir(dir).catch(error => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  const out = []
  for (const name of names.filter(n => n.endsWith('.md') && !isGeneratedMemoryFile(n)).sort()) {
    const text = await readFile(join(dir, name), 'utf8')
    for (const entry of entriesOf(text)) out.push({ file: name, ...entry })
  }
  return out
}

/**
 * Filter the child's net-new entries: inherited entries are never merged back,
 * parent-existing entries are skipped, and repeated child entries collapse.
 */
export function netNewMemories({ childEntries, parentEntries, inherited }) {
  const inheritedSet = new Set((Array.isArray(inherited) ? inherited : []).map(normalizeEntry))
  const parentSet = new Set((Array.isArray(parentEntries) ? parentEntries : []).map(item => item.normalized))
  const seen = new Set()
  const newMemories = []
  let inheritedCount = 0
  let existingCount = 0
  let duplicateCount = 0
  for (const item of Array.isArray(childEntries) ? childEntries : []) {
    if (inheritedSet.has(item.normalized)) { inheritedCount += 1; continue }
    if (parentSet.has(item.normalized)) { existingCount += 1; continue }
    if (seen.has(item.normalized)) { duplicateCount += 1; continue }
    seen.add(item.normalized)
    newMemories.push({ file: item.file, text: item.text, normalized: item.normalized })
  }
  return {
    newMemories,
    skippedCounts: {
      inherited: inheritedCount,
      existing: existingCount,
      duplicate: duplicateCount,
      total: Array.isArray(childEntries) ? childEntries.length : 0,
    },
  }
}

/** One filesystem-safe topic suffix for a child display name. */
const safeFileName = (name, fallback) => {
  const cleaned = squash(name)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
  const chars = [...(cleaned || fallback)]
  return chars.slice(0, 40).join('') || 'child'
}

/** Cap a hand-off file at the memory topic limit without splitting a code point. */
const capText = (text, limit) => {
  const chars = [...String(text ?? '')]
  if (chars.length <= limit) return chars.join('')
  return chars.slice(0, Math.max(1, limit - 1)).join('') + '…'
}

/** The independent parent memory topic written by a silent hand-off. */
export function formatHandoff({ childName, parentName, mergedAt, prompt, summary, writeCount }) {
  return [
    `# 汇回简报 · ${childName}`,
    '',
    `- 父群：${parentName}`,
    `- 汇回时间：${mergedAt}`,
    `- 分支目的：${squash(prompt) || '（未记录）'}`,
    `- 写入记忆：${writeCount} 条`,
    '',
    String(summary ?? '').trim() || '（本次仅写入勾选记忆，未填写结论简报。）',
    '',
  ].join('\n')
}

const normalizeSelected = value => {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new MergeError('selectedMemories 必须是数组', 'dsbot-group-tree/merge-preflight')
  const out = []
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) {
      throw new MergeError('selectedMemories 含空项', 'dsbot-group-tree/merge-preflight')
    }
    const text = item.trim()
    if (seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

/** Load the direct-parent edge and both memory directories for preview/apply. */
async function loadMergeContext(input, options) {
  const memoryRoot = resolveMemoryRoot(options)
  const dbPath = resolveDbPath(options)
  const childRoomId = safeSegment(input.childRoomId, 'childRoomId')
  const edge = await getEdge(dbPath, childRoomId)
  if (!edge) {
    throw new MergeError(`sqlite edges 中没有子群血缘：${childRoomId}`, 'dsbot-group-tree/merge-preflight')
  }
  const hasParentInput = input.parentRoomId !== undefined &&
    input.parentRoomId !== null && input.parentRoomId !== ''
  if (input.apply === true && !hasParentInput) {
    throw new MergeError(
      'apply 必须显式提供 parentRoomId（直接父群）',
      'dsbot-group-tree/merge-preflight',
    )
  }
  // Preview may omit the parent id; SQLite still supplies the only legal target.
  const parentRoomId = hasParentInput
    ? safeSegment(input.parentRoomId, 'parentRoomId')
    : edge.parentRoomId
  if (edge.parentRoomId !== parentRoomId) {
    throw new MergeError(
      `单步汇回只允许直接父群：${childRoomId} 的直接父群是 ${edge.parentRoomId}，不是 ${parentRoomId}`,
      'dsbot-group-tree/merge-apply-order',
    )
  }
  const names = options?.names instanceof Map
    ? options.names
    : new Map(Object.entries(options?.names ?? {}))
  const nameOf = id => names.get(id) || id
  const childName = squash(input.childName) || nameOf(childRoomId)
  const parentName = nameOf(parentRoomId)
  const parentDir = join(memoryRoot, 'groups', parentRoomId)
  const childDir = join(memoryRoot, 'groups', childRoomId)
  const [childEntries, parentEntries] = await Promise.all([
    readEntries(childDir), readEntries(parentDir),
  ])
  return {
    memoryRoot,
    dbPath,
    edge,
    parentRoomId,
    childRoomId,
    childName,
    parentName,
    parentDir,
    childDir,
    childEntries,
    parentEntries,
  }
}

/** Delete a child room only when its edge is already merged. */
async function archiveChild(bot, input, options) {
  const dbPath = resolveDbPath(options)
  const childRoomId = safeSegment(input.childRoomId, 'childRoomId')
  const edge = await getEdge(dbPath, childRoomId)
  if (!edge) {
    throw new MergeError(`sqlite edges 中没有子群血缘：${childRoomId}`, 'dsbot-group-tree/merge-preflight')
  }
  if (edge.status !== 'merged') {
    throw new MergeError(
      `只有已汇回的子群才能归档删除：${childRoomId} 当前 status=${edge.status}`,
      'dsbot-group-tree/merge-archive-forbidden',
    )
  }
  await bot.call('delete-room', { id: childRoomId })
  return {
    ok: true,
    verb: 'merge',
    archived: true,
    childRoomId,
    parentRoomId: edge.parentRoomId,
    status: edge.status,
  }
}

/**
 * @param {{call:(endpoint:string,payload?:object)=>Promise<any>}} bot
 * @param {{childRoomId:string,parentRoomId?:string,action?:string,apply?:boolean,summary?:string,selectedMemories?:string[],postToParent?:boolean,draftSummary?:boolean,childName?:string}} input
 * @param {{memoryRoot?:string,dbPath?:string,llm?:object|null,names?:Map<string,string>|Record<string,string>,now?:Date}} options
 */
export async function performMerge(bot, input = {}, options = {}) {
  if (input?.action === ARCHIVE_ACTION) return archiveChild(bot, input, options)

  const context = await loadMergeContext(input, options)
  const { newMemories, skippedCounts } = netNewMemories({
    childEntries: context.childEntries,
    parentEntries: context.parentEntries,
    inherited: context.edge.inherited,
  })
  const base = {
    verb: 'merge',
    implemented: true,
    childRoomId: context.childRoomId,
    childName: context.childName,
    parentRoomId: context.parentRoomId,
    parentName: context.parentName,
    directParentRoomId: context.edge.parentRoomId,
    status: context.edge.status,
    mergedAt: context.edge.mergedAt,
  }

  // Preview performs no writes and no mutating bot calls.
  if (input.apply !== true) {
    let draftSummary = ''
    let draftStatus = 'skipped'
    if (input.draftSummary !== false) {
      const draft = await draftMergeBrief({
        bot,
        llm: options.llm,
        childRoomId: context.childRoomId,
        childName: context.childName,
        parentName: context.parentName,
        prompt: context.edge.prompt,
      })
      draftSummary = draft.text
      draftStatus = draft.status
    }
    return {
      ...base,
      ok: true,
      preview: true,
      draftSummary,
      draftStatus,
      newMemories,
      skippedCounts,
    }
  }

  const summary = String(input.summary ?? '').trim()
  const selected = normalizeSelected(input.selectedMemories)
  if (!summary && selected.length === 0) {
    throw new MergeError(
      'summary 与 selectedMemories 不能同时为空',
      'dsbot-group-tree/merge-preflight',
    )
  }

  // Only entries the preview classified as net-new may be written back.
  const byNormalized = new Map(newMemories.map(item => [item.normalized, item]))
  const chosen = []
  for (const text of selected) {
    const hit = byNormalized.get(normalizeEntry(text))
    if (!hit) {
      throw new MergeError(
        `selectedMemories 不在子群净新增记忆内：${text}`,
        'dsbot-group-tree/merge-preflight',
      )
    }
    if (!chosen.includes(hit)) chosen.push(hit)
  }

  const now = options.now ?? new Date()
  const mergedAt = localIso(now)
  const writes = []
  for (const item of chosen) {
    await bot.call('memory-add', { roomId: context.parentRoomId, scope: 'group', text: item.text })
    writes.push(item.text)
  }

  // Silent hand-off: an independent parent memory topic, never a chat message.
  const handoff = capText(formatHandoff({
    childName: context.childName,
    parentName: context.parentName,
    mergedAt,
    prompt: context.edge.prompt,
    summary,
    writeCount: writes.length,
  }), HANDOFF_MAX)
  await mkdir(context.parentDir, { recursive: true })
  const handoffFile = `汇回简报-${safeFileName(context.childName, context.childRoomId)}.md`
  await writeFile(join(context.parentDir, handoffFile), handoff, 'utf8')

  // Waking the parent chat is an explicit opt-in.
  const postedToParent = input.postToParent === true
  if (postedToParent) {
    await bot.call('send', { sessionId: context.parentRoomId, text: handoff })
  }

  await markMerged(context.dbPath, context.childRoomId, { mergedAt, mergeSummary: summary })

  return {
    ...base,
    ok: true,
    applied: true,
    status: 'merged',
    mergedAt,
    writes,
    writeCount: writes.length,
    selectedCount: chosen.length,
    postedToParent,
    handoffFile,
  }
}
