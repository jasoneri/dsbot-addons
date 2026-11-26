/**
 * Preview and apply bottom-up memory merges for SQLite lineage edges.
 *
 * Each child has a signature sidecar in its parent's memory directory. Preview
 * is the default and never writes files or calls the bot. Apply requires valid
 * ancestry, complete conflict signatures where needed, and successful gate
 * checks before any add operation writes parent memory.
 *
 * Classification order is inherited, declared, exact, substring, then missing.
 * Inherited entries are never merged back implicitly. Supersede and discard
 * record decisions but do not write memory.
 *
 * The bot channel mirrors fork.js's authenticated in-process owner peer.
 * Parent memory additions require the host's semantic memory-add operation.
 *
 * @module dsbot-group-tree/merge
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { allEdges, lineageUp, mergeProjection } from './db.js'

export const ACTIONS = Object.freeze(['add', 'supersede', 'discard'])

const META = /\s*\[([A-Za-z][\w-]*:[^\];]*(?:;\s*[A-Za-z][\w-]*:[^\];]*)*)\]\s*$/
const BULLET = /^\s*[-*]\s+(.*)$/
const HEADING = /^#{1,6}\s/
const INDEX = /^##\s+index\s*$/i

/** Normalize entries consistently for comparison and gate verification. */
export function normalizeEntry(text) {
  const raw = String(text ?? '')
  const m = BULLET.exec(raw)
  const t = m ? m[1] : raw
  return t.replace(META, '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
}

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex')

export class MergeError extends Error {
  constructor(message, code = 'dsbot-group-tree/merge-error') {
    super(message)
    this.name = 'MergeError'
    this.code = code
  }
}

const resolveMemoryRoot = options => {
  const root = options?.memoryRoot
  if (typeof root !== 'string' || root.trim() === '' || !root.startsWith('/')) {
    throw new MergeError(
      'memoryRoot 未注入：需要宿主 profileContext.home 派生的绝对路径',
      'dsbot-group-tree/memory-root-required',
    )
  }
  return root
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

/** Read normalized memory bullets outside the index section. */
const entriesOf = text => {
  const out = []
  let inIndex = false
  for (const line of String(text ?? '').split('\n')) {
    if (HEADING.test(line)) { inIndex = INDEX.test(line); continue }
    if (inIndex) continue
    const m = BULLET.exec(line)
    if (!m) continue
    const entry = normalizeEntry(m[1])
    if (entry) out.push(entry)
  }
  return out
}

const readEntries = async dir => {
  const names = await readdir(dir).catch(error => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  const out = []
  for (const name of names.filter(n => n.endsWith('.md')).sort()) {
    const text = await readFile(join(dir, name), 'utf8')
    for (const entry of entriesOf(text)) out.push({ file: name, entry })
  }
  return out
}

/**
 * Classify declared actions before exact matches so signature and gate checks
 * remain visible even when the parent already contains an entry.
 */
export function classifyMerge({ childEntries, parentEntries, inherited, declared }) {
  const parentSet = new Set(parentEntries.map(item => item.entry))
  const parentLines = [...parentSet].sort()
  const buckets = {
    inherited: [], gone: [], added: [], supersede: [], discard: [],
    exact: [], sub: [], miss: [],
  }
  for (const item of childEntries) {
    const e = item.entry
    if (inherited.has(e)) {
      buckets.inherited.push(item)
      if (!parentSet.has(e)) buckets.gone.push(item)
      continue
    }
    const rec = declared.get(e)
    if (rec) {
      const bucket = { add: 'added', supersede: 'supersede', discard: 'discard' }[rec.action]
      if (bucket) buckets[bucket].push({ ...item, rec })
      else buckets.miss.push(item)
      continue
    }
    if (parentSet.has(e)) { buckets.exact.push(item); continue }
    if (parentLines.some(line => line.includes(e))) { buckets.sub.push(item); continue }
    buckets.miss.push(item)
  }
  return buckets
}

const countsOf = buckets => Object.fromEntries(
  Object.entries(buckets).map(([key, items]) => [key, items.length]),
)

/** Build the user-facing merge dialog from actionable decisions. */
export function mergeDialog({ childRoomId, childName, forkedAt, buckets }) {
  const listed = [...buckets.added, ...buckets.supersede, ...buckets.discard]
  const discarded = buckets.discard.length
  const replaced = buckets.supersede.length
  return {
    groups: [{
      childRoomId,
      childName,
      forkedAt: forkedAt ?? null,
      pending: listed.length,
      conflicts: discarded + replaced,
    }],
    reminder: `将把 1 个子群的 ${listed.length} 条记忆并入本群。其中 ${discarded} 条会被丢弃、${replaced} 条会替换本群现有条目。`,
    entries: listed.map(({ file, entry, rec }) => ({
      file,
      action: rec.action,
      text: entry,
      replacedWith: rec.replacedWith,
      reason: rec.reason,
    })),
    collapsed: {
      inherited: buckets.inherited.length,
      exact: buckets.exact.length,
      sub: buckets.sub.length,
      miss: buckets.miss.length,
    },
  }
}

/** Run the configured merge gate; execution failure is an explicit refusal. */
const defaultRunGate = ({ gateScript, memoryRoot, parentRoomId, childRoomId, text }) => {
  const r = spawnSync('bash', [gateScript, parentRoomId, childRoomId, text], {
    env: { ...process.env, MEMROOT: memoryRoot },
    encoding: 'utf8',
  })
  if (r.error) {
    throw new MergeError(
      `merge-gate.sh 无法执行：${String(r.error.message ?? r.error)}`,
      'dsbot-group-tree/merge-gate-unavailable',
    )
  }
  return { status: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() }
}

/**
 * @param {{call:(endpoint:string,payload?:object)=>Promise<any>}} bot
 * @param {{parentRoomId:string,childRoomId:string,decisions?:object[],signature?:object,apply?:boolean,childName?:string}} input
 * @param {{memoryRoot?:string,dbPath?:string,now?:Date,gateScript?:string,runGate?:Function}} options
 */
export async function performMerge(bot, input = {}, options = {}) {
  const memoryRoot = resolveMemoryRoot(options)
  const dbPath = options?.dbPath
  if (typeof dbPath !== 'string' || dbPath.trim() === '' || !dbPath.startsWith('/')) {
    throw new MergeError('dbPath 未注入：需要宿主 profileContext.home 派生的绝对路径', 'dsbot-group-tree/db-path-required')
  }
  // Validate request shape before file reads or bot calls.
  const parentRoomId = safeSegment(input.parentRoomId, 'parentRoomId')
  const childRoomId = safeSegment(input.childRoomId, 'childRoomId')
  const now = options.now ?? new Date()
  const gateScript = options.gateScript ??
    fileURLToPath(new URL('../../merge-gate.sh', import.meta.url))
  const runGate = options.runGate ?? defaultRunGate
  const apply = input.apply === true
  const signature = input.signature ?? {}

  const decisions = input.decisions ?? []
  if (!Array.isArray(decisions)) throw new MergeError('decisions 必须是数组')
  const declared = new Map()
  for (const d of decisions) {
    if (!d || typeof d !== 'object') throw new MergeError('decisions 含非对象项')
    const key = normalizeEntry(d.text)
    const action = String(d.action ?? '')
    if (!key || !ACTIONS.includes(action)) {
      throw new MergeError(
        `decisions 记录不完整（需 text + action=add|supersede|discard）：${JSON.stringify(d).slice(0, 120)}`,
      )
    }
    if (declared.has(key)) throw new MergeError(`decisions 重复条目：${key}`)
    declared.set(key, {
      action,
      text: String(d.text),
      replacedWith: d.replacedWith == null ? null : String(d.replacedWith),
      reason: String(d.reason ?? ''),
    })
  }

  // Walk SQLite ancestry leaf-first and reject corrupt cycles or excessive
  // depth. Apply is restricted to the direct parent; preview may target ancestors.
  const rows = await allEdges(dbPath)
  const chain = lineageUp(rows, childRoomId)
  if (chain.length < 2) {
    throw new MergeError(`sqlite edges 中没有子群血缘：${childRoomId}`, 'dsbot-group-tree/merge-preflight')
  }
  const ancestorIds = new Set(chain.slice(1).map(node => node.roomId))
  if (!ancestorIds.has(parentRoomId)) {
    throw new MergeError(
      `sqlite 血缘 parentRoomId 不在祖先链：${parentRoomId} 不在 ${chain.map(node => node.roomId).join(' -> ')}`,
      'dsbot-group-tree/merge-preflight',
    )
  }
  const directParentRoomId = chain[0].parentRoomId
  if (apply && parentRoomId !== directParentRoomId) {
    throw new MergeError(
      `apply 只能逐层执行：本次 parentRoomId 必须是 ${directParentRoomId}，${parentRoomId} 是更上层的祖先`,
      'dsbot-group-tree/merge-apply-order',
    )
  }
  const names = options?.names instanceof Map
    ? options.names
    : new Map(Object.entries(options?.names ?? {}))
  const roomName = id => names.get(id) || id
  const leafName = String(input.childName ?? roomName(childRoomId))
  const nameOf = id => (id === childRoomId ? leafName : roomName(id))
  const projection = mergeProjection(chain, nameOf)
  const edge = chain[0]

  const parentDir = join(memoryRoot, 'groups', parentRoomId)
  const childDir = join(memoryRoot, 'groups', childRoomId)
  const inherited = new Set(
    (Array.isArray(input.inherited) ? input.inherited : []).map(normalizeEntry),
  )
  const [childEntries, parentEntries] = await Promise.all([
    readEntries(childDir), readEntries(parentDir),
  ])

  // Supersede decisions must identify an existing parent entry.
  const parentSet = new Set(parentEntries.map(item => item.entry))
  for (const [key, rec] of declared) {
    if (rec.action === 'supersede') {
      const target = normalizeEntry(rec.replacedWith ?? '')
      if (!target || !parentSet.has(target)) {
        throw new MergeError(`supersede 指向的父群条目不存在：${key} -> ${target || '(空)'}`)
      }
    }
  }

  const buckets = classifyMerge({ childEntries, parentEntries, inherited, declared })
  const dialog = mergeDialog({
    childRoomId, childName: leafName, forkedAt: edge.forkedAt ?? null, buckets,
  })
  const base = {
    verb: 'merge', implemented: true,
    parentRoomId, childRoomId,
    directParentRoomId,
    direction: projection.direction,
    leafRoomId: projection.leafRoomId,
    rootRoomId: projection.rootRoomId,
    layerCount: projection.layerCount,
    mergeOrder: projection.mergeOrder,
    mergeSteps: projection.mergeSteps,
    classification: countsOf(buckets),
    dialog,
  }

  // Refuse attempts to resurrect inherited entries without explicit review.
  const resurrect = [...declared.keys()].filter(key => inherited.has(key))
  if (apply && resurrect.length > 0) {
    return {
      ...base, ok: false, applied: false, refused: true,
      reason: 'inherited-not-auto-merged',
      message: 'inherited 条目不自动并回：父群已删的记忆需群里签字确认是否让子群旧版本复活',
      warnings: resurrect.map(key => `GONE  [${childRoomId}] ${key}：需签字确认是否让子群旧版本复活`),
    }
  }

  // Preview performs no writes or bot calls.
  if (!apply) {
    return {
      ...base, ok: true, applied: false, preview: true,
      message: '冲突预览：签字齐全并把 apply 置为 true 才会执行写入',
    }
  }

  // Supersede and discard require a complete signature before writing.
  const conflicts = buckets.supersede.length + buckets.discard.length
  const signatureComplete = ['signed_by', 'signed_at', 'signer_session']
    .every(field => typeof signature[field] === 'string' && signature[field].trim() !== '')
  if (conflicts > 0 && !signatureComplete) {
    return {
      ...base, ok: true, applied: false, conflict: true, requiresSignature: true,
      message: 'supersede/discard 必须先有群里签字行（signed_by / signed_at / signer_session）',
    }
  }

  // Persist the per-child signature sidecar before gated additions.
  const signatureName = `_merge.${childRoomId}.json`
  const signatureFile = {
    schema: 1,
    parentRoomId,
    childRoomId,
    childName: leafName,
    mergedAt: localIso(now),
    entries: [...declared.entries()].map(([key, rec]) => ({
      normalized_text: key,
      sha256: sha256(key),
      action: rec.action,
      replacedWith: rec.replacedWith,
      reason: rec.reason,
      childRoomId,
      signed_by: String(signature.signed_by ?? ''),
      signed_at: String(signature.signed_at ?? ''),
      signer_session: String(signature.signer_session ?? ''),
      ...(rec.action === 'add' ? {
        journal_match: {
          scope: `group:${parentRoomId}`,
          time_after: String(signature.signed_at ?? ''),
          op: 'add',
        },
      } : {}),
    })),
  }
  await mkdir(parentDir, { recursive: true })
  await writeFile(
    join(parentDir, signatureName),
    `${JSON.stringify(signatureFile, null, 2)}\n`,
    'utf8',
  )

  // Every addition must pass the gate before any parent memory write.
  const gate = []
  for (const [, rec] of declared) {
    if (rec.action !== 'add') continue
    const r = await runGate({ gateScript, memoryRoot, parentRoomId, childRoomId, text: rec.text })
    gate.push({ text: rec.text, exit: r.status, output: r.output })
    if (r.status !== 0) {
      return {
        ...base, ok: false, applied: false, gateRefused: true,
        gateExit: r.status, gateOutput: r.output, gate,
        signatureFile: signatureName,
        message: `merge-gate.sh 拒绝（退出码 ${r.status}）：没有签字就不许写父群记忆`,
      }
    }
  }

  // Only approved additions write parent group memory through the fixed action.
  const writes = []
  for (const [key, rec] of declared) {
    if (rec.action !== 'add') continue
    await bot.call('memory-add', { roomId: parentRoomId, scope: 'group', text: rec.text })
    writes.push(key)
  }

  return {
    ...base, ok: true, applied: true,
    signatureFile: signatureName,
    gate,
    writes,
    skipped: {
      supersede: buckets.supersede.length,
      discard: buckets.discard.length,
      inherited: buckets.inherited.length,
      exact: buckets.exact.length,
    },
    lineageStore: 'sqlite:edges',
    edgeParentRoomId: edge.parentRoomId,
    edgeForkedAt: edge.forkedAt,
  }
}
