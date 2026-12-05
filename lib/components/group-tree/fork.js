#!/usr/bin/env node
/**
 * Deterministic group forking with transactional lineage and rollback.
 *
 * Workflow: validate all inputs and memory reads, create the child through the
 * host's owner channel, insert the SQLite edge with its inherited snapshot,
 * write the human notice, the byte-identical parent memory review and selected
 * topics, optionally draft a parent background summary, then draft the child
 * goal. SQLite is the only machine lineage source. Any post-creation failure
 * attempts to remove both child and edge while preserving unknown files.
 *
 * Room state is changed only through fixed /api/bot operations on an in-process
 * owner peer. Callers cannot select arbitrary endpoints or host operations.
 *
 * `mode: 'inspect'` is a read-only preflight for the fork dialog: it returns the
 * parent name, the default child name and the parent topics that can be carried.
 */
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deleteEdge, putEdge } from './db.js'
import { draftParentSummary } from './brief.js'
import { isAnyHostAbsolutePath } from '../shared/abs-path.js'

/** The derived topic is a byte-for-byte copy of the parent MEMORY.md. */
export const DERIVED_NAME = '父群记忆回顾.md'
/** Optional model-drafted background, kept out of the 2000-char notice. */
export const PARENT_SUMMARY_NAME = '父群背景摘要.md'
export const MAIN_MEMORY = 'MEMORY.md'
/** Match the host's room notice and member limits. */
export const ROOM_NOTICE_MAX = 2000
export const ROOM_MAX_MEMBERS = 12
/** Room names are display text, but keep them compact in the tree. */
export const CHILD_NAME_MAX = 60

/** Parent room fields copied to the child when present and non-empty. */
const INHERITED_CONFIG_KEYS = ['workDir', 'extraDirs', 'permission', 'mode']

const pad = n => String(n).padStart(2, '0')
const squash = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const normaliseParentNotice = value => String(value ?? '').replace(/[\r\n]+$/, '')

/** Local ISO-8601 with the real offset (toISOString() would shift the date at 06:00 +08). */
const localIso = when => {
  const off = -when.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const tz = `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}:${pad(when.getSeconds())}${tz}`
}

/** Room ids are used as directory names: never let one walk out of memory/groups. */
const safeSegment = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_$.-]+$/.test(value)) {
    throw new Error(`非法 roomId：${JSON.stringify(value)}`)
  }
  return value
}

export class ForkError extends Error {
  constructor(message, code = 'dsbot-group-tree/fork-error') {
    super(message)
    this.name = 'ForkError'
    this.code = code
  }
}

const ROOT_CODE = 'dsbot-group-tree/memory-root-required'
const DB_CODE = 'dsbot-group-tree/db-path-required'

const resolveMemoryRoot = options => {
  const root = options?.memoryRoot
  if (typeof root !== 'string' || root.trim() === '' || !isAnyHostAbsolutePath(root)) {
    throw new ForkError('memoryRoot 未注入：需要宿主 profileContext.home 派生的绝对路径', ROOT_CODE)
  }
  return root
}

const resolveDbPath = options => {
  const dbPath = options?.dbPath
  if (typeof dbPath !== 'string' || dbPath.trim() === '' || !isAnyHostAbsolutePath(dbPath)) {
    throw new ForkError('dbPath 未注入：需要宿主 profileContext.home 派生的绝对路径', DB_CODE)
  }
  return dbPath
}

const assertParentRoomId = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_$.-]+$/.test(value)) {
    throw new ForkError(`非法 parentRoomId：${JSON.stringify(value)}`)
  }
  return value
}

/** Compose the human-readable lineage line stored in the child notice. */
export function lineageLine({ parentName, when, prompt }) {
  const goal = squash(prompt).slice(0, 160)
  const name = squash(parentName)
  return `【父群：${name} · 时间：${localIso(when).slice(0, 10)} · 目的：${goal}】`
}

/**
 * Preserve the parent notice verbatim when it fits the host notice limit.
 * Otherwise use a short pointer; this display text is never parsed as lineage.
 */
export function composeNotice({ parentNotice, parentName, when, prompt }) {
  const lineage = lineageLine({ parentName, when, prompt })
  const pn = normaliseParentNotice(parentNotice)
  const suffix = '【父群 notice 已原文收录】'
  const full = [lineage, pn, suffix].filter(Boolean).join('\n')
  if (full.length <= ROOM_NOTICE_MAX) return { notice: full, lineage }
  const pointer = '【父群 notice 超过 2000 字符上限，请到原群查看】'
  const notice = [lineage, pointer].join('\n')
  if (notice.length > ROOM_NOTICE_MAX) throw new ForkError('血缘段过长，无法写进 2000 字符 notice')
  return {
    notice,
    lineage,
  }
}

/** Default display name when the dialog did not provide one. */
export function defaultChildName(parentName) {
  const name = squash(parentName) || '父群'
  return [...`${name} · 分支`].slice(0, CHILD_NAME_MAX).join('')
}

const resolveChildName = (input, parentName) => {
  const requested = squash(input?.childName ?? '')
  const name = [...(requested || defaultChildName(parentName))].slice(0, CHILD_NAME_MAX).join('')
  if (!name) throw new ForkError('子群名为空')
  return name
}

/**
 * List the parent memory topics a child may carry. The main memory and this
 * plugin's own generated files are excluded because the fork writes them itself.
 */
export async function listParentTopics(parentDir) {
  const entries = await readdir(parentDir).catch(error => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  return entries
    .filter(name => name.endsWith('.md') && name !== MAIN_MEMORY && name !== DERIVED_NAME && name !== PARENT_SUMMARY_NAME)
    .sort()
}

const META = /\s*\[([A-Za-z][\w-]*:[^\];]*(?:;\s*[A-Za-z][\w-]*:[^\];]*)*)\]\s*$/
/** Normalize inherited bullets, excluding the memory index and entry metadata. */
export function inheritedEntries(text) {
  const out = []
  let inIndex = false
  for (const line of String(text ?? '').split('\n')) {
    if (/^#{1,6}\s/.test(line)) {
      inIndex = /^##\s+index\s*$/i.test(line)
      continue
    }
    if (inIndex) continue
    const m = /^\s*[-*]\s+(.*)$/.exec(line)
    if (!m) continue
    const stripped = m[1].replace(META, '')
    if (stripped.trim()) out.push(squash(stripped).toLowerCase())
  }
  return [...new Set(out)].sort()
}

/**
 * Roll back only files written by this fork. Preserve and report unknown topics
 * so concurrent or pre-existing data is never silently deleted.
 */
const rollbackChildFiles = async (childDir, names) => {
  if (!childDir) return []
  const whitelist = new Set(names)
  for (const name of whitelist) {
    try { await unlink(join(childDir, name)) }
    catch (error) { if (error?.code !== 'ENOENT') throw error }
  }
  const remaining = await readdir(childDir).catch(error => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  return remaining.filter(name =>
    name.endsWith('.md') && name !== MAIN_MEMORY && !whitelist.has(name))
}

/** Count non-link bullets in the memory index, which the host rejects. */
export function indexBulletViolations(text) {
  let inIndex = false
  let bad = 0
  for (const line of String(text ?? '').split('\n')) {
    if (/^#{1,6}\s/.test(line)) {
      inIndex = /^##\s+index\s*$/i.test(line)
      continue
    }
    if (!inIndex) continue
    const m = /^\s*[-*]\s+(.*)$/.exec(line)
    if (!m) continue
    if (!/^(\[\[[^\]]+\]\]\s*)+$/.test(m[1].trim())) bad += 1
  }
  return bad
}

const validateMemoryFile = (name, bytes, limit) => {
  const text = bytes.toString('utf8')
  const chars = Array.from(text).length
  if (chars > limit) throw new ForkError(`${name} ${chars}/${limit} 字符超限`)
  const violations = indexBulletViolations(text)
  if (violations > 0) throw new ForkError(`${name} 的 ## Index 段后有 ${violations} 个非链接 bullet`)
}

const topicHints = prompt =>
  [...String(prompt ?? '').matchAll(/\[\[([^\]\n]+)\]\]/g)].map(m => m[1].trim()).filter(Boolean)

/**
 * Copy only explicitly requested topics and [[topic]] hints from the goal.
 * Children do not implicitly inherit the parent's complete memory history.
 */
async function collectCarried(parentDir, requested, prompt) {
  const names = [...new Set([...(Array.isArray(requested) ? requested : []), ...topicHints(prompt)])]
    .map(name => squash(name))
    .filter(Boolean)
    .map(name => name.endsWith('.md') ? name : `${name}.md`)
  if (names.length === 0) return []
  const entries = await readdir(parentDir).catch(error => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  const available = new Set(entries.filter(name => name.endsWith('.md') && name !== MAIN_MEMORY))
  const out = []
  for (const name of names) {
    if (name.includes('/') || name.includes('\\') || name === MAIN_MEMORY ||
        name === DERIVED_NAME || name === PARENT_SUMMARY_NAME) {
      throw new ForkError(`非法 topic 名：${JSON.stringify(name)}`)
    }
    if (!available.has(name)) throw new ForkError(`父群没有点名的 topic：${name}`)
    const bytes = await readFile(join(parentDir, name))
    validateMemoryFile(name, bytes, 16000)
    out.push({ name, bytes })
  }
  return out
}

/** Copy parent room configuration fields that exist and are non-empty. */
function inheritParentConfig(room) {
  const out = {}
  for (const key of INHERITED_CONFIG_KEYS) {
    const value = room?.[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'string' && value.trim() === '') continue
    if (Array.isArray(value) && value.length === 0) continue
    if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) continue
    out[key] = value
  }
  return out
}

/**
 * Call fixed ds-bot operations through an authenticated in-process owner peer.
 * Endpoint names are selected by this module, never supplied by the caller.
 */
export function botChannel(ctx) {
  return {
    async call(endpoint, payload = {}) {
      const peer = ctx.connection.createPeer({ principal: { kind: 'owner' } })
      try {
        const handler = ctx.connection.createSharedFetchHandler('/api')
        const url = new URL('http://dsh.internal/api/bot')
        // Negotiate the shared handler's body mode before creating the Request.
        handler.requestBodyMode({ method: 'POST', url })
        const request = new Request('http://dsh.internal/api/bot', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint, payload }),
        })
        const res = await handler.fetch(request, peer)
        const envelope = await res.json().catch(() => ({}))
        if (res.status !== 200 || envelope?.ok !== true) {
          const message = envelope?.error?.message ?? `HTTP ${res.status}`
          throw new Error(`/api/bot ${endpoint} 失败：${message}`)
        }
        return envelope.value
      } finally {
        await peer.dispose()
      }
    },
  }
}

/** Read-only preflight for the fork dialog. */
async function inspectFork(bot, input, options) {
  const memoryRoot = resolveMemoryRoot(options)
  const parentRoomId = assertParentRoomId(input.parentRoomId)
  const state = await bot.call('state', {})
  if (!Array.isArray(state?.rooms)) {
    throw new ForkError('/api/bot state 未返回 rooms 数组', 'dsbot-group-tree/state-unavailable')
  }
  const parentRoom = state.rooms.find(room => room.id === parentRoomId)
  if (!parentRoom) throw new ForkError(`父群不存在：${parentRoomId}`)
  const parentName = String(parentRoom.name ?? parentRoomId)
  const topics = await listParentTopics(join(memoryRoot, 'groups', parentRoomId))
  return {
    ok: true,
    verb: 'fork',
    mode: 'inspect',
    parentRoomId,
    parentName,
    defaultChildName: defaultChildName(parentName),
    topics,
  }
}

/**
 * @param {{call:(endpoint:string,payload?:object)=>Promise<any>}} bot
 * @param {{mode?:'inspect'|'execute',parentRoomId:string,prompt?:string,carriedTopics?:string[],childName?:string,includeParentSummary?:boolean,forkedBy?:string}} input
 * @param {{memoryRoot?:string,dbPath?:string,llm?:object|null,now?:Date}} options
 */
export async function performFork(bot, input = {}, options = {}) {
  if (input?.mode === 'inspect') return inspectFork(bot, input, options)

  const memoryRoot = resolveMemoryRoot(options)
  const dbPath = resolveDbPath(options)
  const now = options.now ?? new Date()
  const parentRoomId = assertParentRoomId(input.parentRoomId)
  const prompt = squash(input.prompt)
  if (!prompt) throw new ForkError('缺少 prompt（fork 目标）')

  // Complete all validation and reads before creating the child room.
  const state = await bot.call('state', {})
  if (!Array.isArray(state?.rooms)) throw new ForkError('/api/bot state 未返回 rooms 数组', 'dsbot-group-tree/state-unavailable')
  const parentRoom = state.rooms.find(room => room.id === parentRoomId)
  if (!parentRoom) throw new ForkError(`父群不存在：${parentRoomId}`)
  const members = Array.isArray(parentRoom.members) ? [...new Set(parentRoom.members)] : []
  if (members.length < 2) throw new ForkError('父群成员不足 2 个 Bot，无法复制成员建子群')
  if (members.length > ROOM_MAX_MEMBERS) throw new ForkError(`父群成员 ${members.length} > ${ROOM_MAX_MEMBERS}`)

  const parentName = String(parentRoom.name ?? parentRoomId)
  const parentDir = join(memoryRoot, 'groups', parentRoomId)
  const memoryBytes = await readFile(join(parentDir, MAIN_MEMORY)).catch(error => {
    if (error?.code === 'ENOENT') return null
    throw error
  })
  if (memoryBytes !== null) validateMemoryFile(MAIN_MEMORY, memoryBytes, 4000)
  const carried = await collectCarried(parentDir, input.carriedTopics, prompt)
  if (carried.length + (memoryBytes !== null ? 1 : 0) > 40) throw new ForkError('topic 数超过 40')
  const noticePlan = composeNotice({
    parentNotice: parentRoom.notice ?? '',
    parentName,
    when: now,
    prompt,
  })
  const childName = resolveChildName(input, parentName)

  const inherited = [...new Set(
    [memoryBytes, ...carried.map(entry => entry.bytes)]
      .filter(bytes => bytes !== null)
      .flatMap(bytes => inheritedEntries(bytes.toString('utf8'))),
  )].sort()

  // The host owns room state; notice and mode are applied separately.
  const admin = typeof parentRoom.admin === 'string' && members.includes(parentRoom.admin)
    ? parentRoom.admin
    : undefined
  const created = await bot.call('create-room', {
    members,
    name: childName,
    ...(admin !== undefined ? { admin } : {}),
    // Only a pre-existing section ID is inherited. Passing `section` (a name)
    // could silently create a duplicate section; a stale sectionId must fail
    // loud through ds-bot's `resolveSectionInput` instead.
    ...(parentRoom.sectionId ? { sectionId: parentRoom.sectionId } : {}),
  })
  const childRoomId = safeSegment(created?.id)

  let childDir = null
  let writtenNames = []
  let edgeWritten = false
  try {
    // Persist the parent edge before fallible notice and memory operations.
    // The rollback path removes both the edge and child if a later step fails.
    const forkedAt = localIso(now)
    const edge = await putEdge(dbPath, {
      childRoomId,
      parentRoomId,
      forkedAt,
      prompt,
      inherited,
    })
    edgeWritten = true

    // The room notice is a human summary, never a lineage sidecar. Parent
    // runtime settings are copied so the child can actually run the branch.
    await bot.call('update-room', {
      id: childRoomId,
      notice: noticePlan.notice,
      ...inheritParentConfig(parentRoom),
    })

    // Write only the selected child memory topics.
    childDir = join(memoryRoot, 'groups', childRoomId)
    const existing = await readdir(childDir).catch(error => {
      if (error?.code === 'ENOENT') return []
      throw error
    })
    const strayTopics = existing.filter(name => name.endsWith('.md') && name !== MAIN_MEMORY)
    if (strayTopics.length > 0) {
      throw new ForkError(`子群已有未登记的 topic .md，拒绝覆盖：${strayTopics.join(',')}`)
    }
    await mkdir(childDir, { recursive: true })
    const derivedName = memoryBytes === null ? null : DERIVED_NAME
    writtenNames = [
      ...(derivedName === null ? [] : [derivedName]),
      ...carried.map(entry => entry.name),
    ]
    // Byte-for-byte copy: case and [source:...] metadata stay intact.
    if (memoryBytes !== null) await writeFile(join(childDir, derivedName), memoryBytes)
    for (const entry of carried) await writeFile(join(childDir, entry.name), entry.bytes)

    // Optional parent background; a missing model or empty room never blocks
    // the fork, it only reports the degradation.
    let summaryStatus = 'skipped'
    if (input.includeParentSummary === true) {
      const draft = await draftParentSummary({
        bot,
        llm: options.llm,
        roomId: parentRoomId,
        roomName: parentName,
        prompt,
      })
      summaryStatus = draft.status
      if (draft.status === 'ok' && draft.text) {
        await writeFile(join(childDir, PARENT_SUMMARY_NAME), `${draft.text}\n`, 'utf8')
        writtenNames.push(PARENT_SUMMARY_NAME)
      }
    }

    // Draft the fork goal through the host's native goal mechanism.
    await bot.call('goal-draft', { roomId: childRoomId, text: prompt.slice(0, 2000) })

    return {
      ok: true,
      verb: 'fork',
      mode: 'execute',
      implemented: true,
      forked: true,
      parentRoomId,
      childRoomId,
      childName,
      forkedAt,
      prompt,
      edgeChanges: edge.changes,
      lineageStore: 'sqlite:edges',
      carried: carried.map(entry => entry.name),
      derived: derivedName,
      inheritedCount: inherited.length,
      summaryStatus,
      noticeChars: noticePlan.notice.length,
    }
  } catch (error) {
    // Roll back partial state and include cleanup failures in the thrown error.
    let rolledBack = false
    let edgeRolledBack = false
    let cleanupNote = ''
    if (edgeWritten) {
      try {
        await deleteEdge(dbPath, childRoomId)
        edgeRolledBack = true
      } catch (edgeError) {
        cleanupNote = `；sqlite 边回滚失败：${String(edgeError?.message ?? edgeError)}`
      }
    }
    try {
      await bot.call('delete-room', { id: childRoomId })
      rolledBack = true
    } catch { /* Report rollback failure in the error below. */ }
    try {
      const unknown = await rollbackChildFiles(childDir, writtenNames)
      if (unknown.length > 0) cleanupNote += `；未知 .md 未删除（保留现场）：${unknown.join(',')}`
    } catch (cleanupError) {
      cleanupNote += `；本轮文件回滚失败：${String(cleanupError?.message ?? cleanupError)}`
    }
    throw new ForkError(
      `fork 第 1b–5 步失败，${rolledBack ? '已回滚' : '未能回滚'}子群 ${childRoomId}` +
      `，sqlite 边${edgeWritten ? (edgeRolledBack ? '已删除' : '删除失败') : '未写入'}` +
      `：${String(error?.message ?? error)}${cleanupNote}`,
      'dsbot-group-tree/fork-rollback',
    )
  }
}
