/**
 * SQLite lineage persistence for the group-tree host.
 *
 * The single lineage source is the configured bot/dsbot-group-tree.sqlite file,
 * with one edges row per child room. Connections set a busy timeout and WAL
 * before checking user_version; schema changes use BEGIN IMMEDIATE to serialize
 * concurrent initialization. Version 2 adds merge state and the inherited-entry
 * snapshot while keeping every version 1 row intact. Callers own and close each
 * returned connection.
 *
 * This module is host-only and dynamically imports node:sqlite on first use.
 *
 * @module dsbot-group-tree/db
 */
import { isAnyHostAbsolutePath } from '../shared/abs-path.js'

export const DB_SCHEMA_VERSION = 2
export const MAX_TREE_DEPTH = 32
export const DB_PATH_CODE = 'dsbot-group-tree/db-path-required'
export const LINEAGE_CYCLE_CODE = 'dsbot-group-tree/lineage-cycle'
export const LINEAGE_DEPTH_CODE = 'dsbot-group-tree/lineage-depth'
export const LINEAGE_INVALID_CODE = 'dsbot-group-tree/lineage-invalid'

const ROOM_ID_RE = /^[A-Za-z0-9_$.-]+$/
const EDGE_COLUMNS = 'child_room_id, parent_room_id, forked_at, prompt, status, merged_at, merge_summary, inherited_json'
const EDGES_DDL = `CREATE TABLE edges (
  child_room_id TEXT PRIMARY KEY,
  parent_room_id TEXT NOT NULL,
  forked_at TEXT NOT NULL,
  prompt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  merged_at TEXT,
  merge_summary TEXT,
  inherited_json TEXT NOT NULL DEFAULT '[]'
)`
const INSERT_EDGE = `INSERT INTO edges (${EDGE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
const SELECT_EDGE = `SELECT ${EDGE_COLUMNS} FROM edges WHERE child_room_id = ?`
const SELECT_ALL_EDGES = `SELECT ${EDGE_COLUMNS} FROM edges ORDER BY forked_at, child_room_id`
const SELECT_CHILDREN = `SELECT ${EDGE_COLUMNS} FROM edges WHERE parent_room_id = ? ORDER BY forked_at, child_room_id`
const SELECT_PARENT = 'SELECT parent_room_id FROM edges WHERE child_room_id = ?'

const isAbsolutePosixPath = isAnyHostAbsolutePath

/** Read connection-scoped PRAGMA values from an existing openDb() handle. */
export function connectionPragma(db) {
  return {
    busyTimeout: Number(db.prepare('PRAGMA busy_timeout').get()?.timeout ?? 0),
    journalMode: String(db.prepare('PRAGMA journal_mode').get()?.journal_mode ?? ''),
    userVersion: Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0),
    pid: process.pid,
  }
}

export class DbPathError extends Error {
  constructor(message = 'dbPath 未注入：需要宿主 profileContext.home 派生的绝对路径') {
    super(message)
    this.name = 'DbPathError'
    this.code = DB_PATH_CODE
  }
}

export function assertDbPath(dbPath) {
  if (typeof dbPath !== 'string' || dbPath.trim() === '' || !isAbsolutePosixPath(dbPath)) {
    throw new DbPathError()
  }
  return dbPath
}

/** Stable lineage failures preserved in API error envelopes. */
export class LineageError extends Error {
  constructor(message, code = LINEAGE_INVALID_CODE) {
    super(message)
    this.name = 'LineageError'
    this.code = code
  }
}

const assertRoomId = (value, label) => {
  if (typeof value !== 'string' || !ROOM_ID_RE.test(value)) {
    throw new LineageError(`非法 ${label}：${JSON.stringify(value)}`, LINEAGE_INVALID_CODE)
  }
  return value
}

/** Inherited entries are normalized strings; duplicates and blanks are dropped. */
const normalizeInherited = value => {
  const list = Array.isArray(value) ? value : []
  const out = []
  const seen = new Set()
  for (const item of list) {
    if (typeof item !== 'string') continue
    const text = item.trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

const normalizeEdge = edge => {
  const childRoomId = assertRoomId(edge?.childRoomId, 'childRoomId')
  const parentRoomId = assertRoomId(edge?.parentRoomId, 'parentRoomId')
  const forkedAt = String(edge?.forkedAt ?? '')
  const prompt = String(edge?.prompt ?? '')
  if (!forkedAt.trim()) throw new Error('forkedAt 不能为空')
  if (!prompt.trim()) throw new Error('prompt 不能为空')
  const inherited = normalizeInherited(edge?.inherited)
  return {
    childRoomId,
    parentRoomId,
    forkedAt,
    prompt,
    inherited,
    inheritedJson: JSON.stringify(inherited),
  }
}

/** Parse the stored inherited snapshot; corrupt JSON reads as an empty list. */
const parseInherited = raw => {
  if (typeof raw !== 'string' || raw.trim() === '') return []
  try {
    const value = JSON.parse(raw)
    return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
  } catch {
    return []
  }
}

const rowToEdge = row => ({
  childRoomId: row.child_room_id,
  parentRoomId: row.parent_room_id,
  forkedAt: row.forked_at,
  prompt: row.prompt,
  status: row.status ?? 'active',
  mergedAt: row.merged_at ?? null,
  mergeSummary: row.merge_summary ?? null,
  inherited: parseInherited(row.inherited_json),
})

const tableExists = db =>
  Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='edges'").get())

/** Add any version 2 column missing from an existing edges table. */
const ensureEdgeColumns = db => {
  const columns = new Set(db.prepare('PRAGMA table_info(edges)').all().map(column => String(column.name)))
  if (!columns.has('status')) {
    db.exec("ALTER TABLE edges ADD COLUMN status TEXT NOT NULL DEFAULT 'active'")
  }
  if (!columns.has('merged_at')) {
    db.exec('ALTER TABLE edges ADD COLUMN merged_at TEXT')
  }
  if (!columns.has('merge_summary')) {
    db.exec('ALTER TABLE edges ADD COLUMN merge_summary TEXT')
  }
  if (!columns.has('inherited_json')) {
    db.exec("ALTER TABLE edges ADD COLUMN inherited_json TEXT NOT NULL DEFAULT '[]'")
  }
}

/**
 * Open SQLite, set PRAGMAs, and initialize or migrate the schema transactionally.
 * The caller must close the returned DatabaseSync handle in finally.
 */
export async function openDb(dbPath) {
  assertDbPath(dbPath)
  const sqlite = await import('node:sqlite')
  const DatabaseSync = sqlite.DatabaseSync ?? sqlite.default?.DatabaseSync
  if (typeof DatabaseSync !== 'function') {
    throw new Error('node:sqlite 未提供 DatabaseSync')
  }
  const db = new DatabaseSync(dbPath)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    db.exec('PRAGMA journal_mode = WAL')
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
    if (version > DB_SCHEMA_VERSION) {
      throw new Error(`dsbot-group-tree.sqlite schema 版本 ${version} 高于本插件支持的 ${DB_SCHEMA_VERSION}`)
    }
    if (version < DB_SCHEMA_VERSION) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const current = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
        if (current < DB_SCHEMA_VERSION) {
          if (!tableExists(db)) db.exec(EDGES_DDL)
          else ensureEdgeColumns(db)
          db.exec(`PRAGMA user_version = ${DB_SCHEMA_VERSION}`)
        }
        db.exec('COMMIT')
      } catch (error) {
        try { db.exec('ROLLBACK') } catch {}
        throw error
      }
    }
    return db
  } catch (error) {
    try { db.close() } catch {}
    throw error
  }
}

/** Reject cycles and ancestry deeper than MAX_TREE_DEPTH before insertion. */
export function assertAcyclic(db, childRoomId, parentRoomId) {
  assertRoomId(childRoomId, 'childRoomId')
  assertRoomId(parentRoomId, 'parentRoomId')
  const seen = new Set()
  const chain = []
  const statement = db.prepare(SELECT_PARENT)
  let current = parentRoomId
  let hops = 0
  while (current) {
    if (current === childRoomId || seen.has(current)) {
      throw new LineageError(`血缘成环：${[...chain, current].join(' -> ')}`, LINEAGE_CYCLE_CODE)
    }
    seen.add(current)
    chain.push(current)
    const row = statement.get(current)
    if (!row) return { hops, chain }
    const next = row.parent_room_id
    if (typeof next !== 'string' || !ROOM_ID_RE.test(next)) {
      throw new LineageError(
        `edges 里 ${current} 的 parent_room_id 非法：${JSON.stringify(next)}`,
        LINEAGE_INVALID_CODE,
      )
    }
    hops += 1
    if (hops > MAX_TREE_DEPTH) {
      throw new LineageError(
        `血缘深度超过 ${MAX_TREE_DEPTH} 层：${[...chain, next].join(' -> ')}`,
        LINEAGE_DEPTH_CODE,
      )
    }
    current = next
  }
  return { hops, chain }
}

/** Return [leaf, parent, ...root], rejecting cycles and excessive depth. */
export function lineageUp(rows, roomId, limit = MAX_TREE_DEPTH) {
  const byChild = new Map(rows.map(row => [row.childRoomId, row]))
  const chain = []
  const seen = new Set()
  let current = roomId
  while (current) {
    if (seen.has(current)) {
      throw new LineageError(
        `血缘成环：${[...chain.map(node => node.roomId), current].join(' -> ')}`,
        LINEAGE_CYCLE_CODE,
      )
    }
    seen.add(current)
    const row = byChild.get(current)
    chain.push({
      roomId: current,
      parentRoomId: row?.parentRoomId ?? null,
      forkedAt: row?.forkedAt ?? null,
      prompt: row?.prompt ?? null,
      status: row?.status ?? 'active',
      mergedAt: row?.mergedAt ?? null,
    })
    if (chain.length - 1 > limit) {
      throw new LineageError(
        `血缘深度超过 ${limit} 层：${chain.map(node => node.roomId).join(' -> ')}`,
        LINEAGE_DEPTH_CODE,
      )
    }
    if (!row) break
    const next = row.parentRoomId
    if (typeof next !== 'string' || !ROOM_ID_RE.test(next)) {
      throw new LineageError(
        `edges 里 ${current} 的 parent_room_id 非法：${JSON.stringify(next)}`,
        LINEAGE_INVALID_CODE,
      )
    }
    current = next
  }
  return chain
}

/** Project a leaf-to-root ancestry into ordered merge operations. */
export function mergeProjection(chain, nameOf = id => id) {
  const mergeOrder = chain.map((node, level) => ({
    roomId: node.roomId,
    name: nameOf(node.roomId),
    parentRoomId: node.parentRoomId,
    parentName: node.parentRoomId ? nameOf(node.parentRoomId) : null,
    forkedAt: node.forkedAt ?? null,
    status: node.status ?? 'active',
    mergedAt: node.mergedAt ?? null,
    level,
    action: node.parentRoomId ? 'merge-into-parent' : 'root',
  }))
  const mergeSteps = mergeOrder
    .filter(item => item.parentRoomId)
    .map(item => ({
      fromRoomId: item.roomId,
      fromName: item.name,
      toRoomId: item.parentRoomId,
      toName: item.parentName,
    }))
  return {
    direction: 'leaf-to-root',
    leafRoomId: mergeOrder.length > 0 ? mergeOrder[0].roomId : null,
    rootRoomId: mergeOrder.length > 0 ? mergeOrder[mergeOrder.length - 1].roomId : null,
    layerCount: mergeOrder.length,
    mergeOrder,
    mergeSteps,
  }
}

export async function putEdge(dbPath, edge) {
  const normalized = normalizeEdge(edge)
  const db = await openDb(dbPath)
  try {
    db.exec('BEGIN IMMEDIATE')
    try {
      assertAcyclic(db, normalized.childRoomId, normalized.parentRoomId)
      const existing = db.prepare(SELECT_EDGE).get(normalized.childRoomId)
      if (existing) throw new Error(`edges 已存在 child_room_id=${normalized.childRoomId}`)
      const result = db.prepare(INSERT_EDGE).run(
        normalized.childRoomId,
        normalized.parentRoomId,
        normalized.forkedAt,
        normalized.prompt,
        'active',
        null,
        null,
        normalized.inheritedJson,
      )
      db.exec('COMMIT')
      return {
        changes: Number(result.changes),
        childRoomId: normalized.childRoomId,
        parentRoomId: normalized.parentRoomId,
        inheritedCount: normalized.inherited.length,
      }
    } catch (error) {
      try { db.exec('ROLLBACK') } catch {}
      throw error
    }
  } finally {
    db.close()
  }
}

/** Mark a child as merged back into its direct parent and store the brief. */
export async function markMerged(dbPath, childRoomId, { mergedAt, mergeSummary } = {}) {
  assertRoomId(childRoomId, 'childRoomId')
  const at = String(mergedAt ?? '').trim()
  if (!at) throw new Error('mergedAt 不能为空')
  const summary = String(mergeSummary ?? '')
  const db = await openDb(dbPath)
  try {
    const result = db.prepare(
      "UPDATE edges SET status = 'merged', merged_at = ?, merge_summary = ? WHERE child_room_id = ?",
    ).run(at, summary, childRoomId)
    return {
      changes: Number(result.changes),
      childRoomId,
      status: 'merged',
      mergedAt: at,
      mergeSummary: summary,
    }
  } finally {
    db.close()
  }
}

export async function getEdge(dbPath, childRoomId) {
  assertRoomId(childRoomId, 'childRoomId')
  const db = await openDb(dbPath)
  try {
    const row = db.prepare(SELECT_EDGE).get(childRoomId)
    return row ? rowToEdge(row) : null
  } finally {
    db.close()
  }
}

export async function allEdges(dbPath) {
  const db = await openDb(dbPath)
  try {
    return db.prepare(SELECT_ALL_EDGES).all().map(rowToEdge)
  } finally {
    db.close()
  }
}

export async function deleteEdge(dbPath, childRoomId) {
  assertRoomId(childRoomId, 'childRoomId')
  const db = await openDb(dbPath)
  try {
    const result = db.prepare('DELETE FROM edges WHERE child_room_id = ?').run(childRoomId)
    return Number(result.changes)
  } finally {
    db.close()
  }
}

export function listChildren(db, parentRoomId) {
  assertRoomId(parentRoomId, 'parentRoomId')
  return db.prepare(SELECT_CHILDREN).all(parentRoomId)
}

/** Inspect schema and connection PRAGMAs through the production open path. */
export async function probeDb(dbPath) {
  const db = await openDb(dbPath)
  try {
    const connection = connectionPragma(db)
    const busyTimeout = connection.busyTimeout
    const journalMode = connection.journalMode
    const userVersion = connection.userVersion
    const master = db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all()
    const tables = master.filter(row => row.type === 'table').map(row => row.name)
    const columns = db.prepare('PRAGMA table_info(edges)').all()
    const columnNames = columns.map(column => column.name)
    const primaryKeys = columns.filter(column => Number(column.pk) > 0).map(column => column.name)
    if (busyTimeout < 5000) throw new Error(`busy_timeout=${busyTimeout} < 5000`)
    if (journalMode !== 'wal') throw new Error(`journal_mode=${journalMode} != wal`)
    if (userVersion < DB_SCHEMA_VERSION) throw new Error(`user_version=${userVersion} < ${DB_SCHEMA_VERSION}`)
    if (tables.length !== 1 || tables[0] !== 'edges') throw new Error(`sqlite_master 业务表不是单表 edges：${JSON.stringify(tables)}`)
    if (primaryKeys.length !== 1 || primaryKeys[0] !== 'child_room_id') {
      throw new Error(`edges 主键不是 child_room_id：${JSON.stringify(primaryKeys)}`)
    }
    for (const required of ['status', 'merged_at', 'merge_summary', 'inherited_json']) {
      if (!columnNames.includes(required)) throw new Error(`edges 缺少列 ${required}`)
    }
    return {
      dbPath,
      busyTimeout,
      journalMode,
      userVersion,
      connection,
      tables,
      primaryKeys,
      edgesSql: master.find(row => row.type === 'table' && row.name === 'edges')?.sql ?? null,
      columns,
      master,
    }
  } finally {
    db.close()
  }
}

/**
 * Build the nested connected subtree around `roomId`: the topmost ancestor is
 * the root, `roomId` itself is role "self", ancestors above it are "ancestor",
 * and every other node below is "descendant".
 */
function buildSubtree(rows, roomId, nameOf) {
  const byChild = new Map(rows.map(row => [row.childRoomId, row]))
  const childrenByParent = new Map()
  for (const row of rows) {
    if (!childrenByParent.has(row.parentRoomId)) childrenByParent.set(row.parentRoomId, [])
    childrenByParent.get(row.parentRoomId).push(row)
  }

  const ancestors = new Set()
  const seen = new Set([roomId])
  let rootId = roomId
  let current = byChild.get(roomId)?.parentRoomId ?? null
  while (current) {
    if (seen.has(current)) {
      throw new LineageError(
        `血缘成环：${[...seen, current].join(' -> ')}`,
        LINEAGE_CYCLE_CODE,
      )
    }
    seen.add(current)
    ancestors.add(current)
    rootId = current
    current = byChild.get(current)?.parentRoomId ?? null
  }

  const roleOf = id => (id === roomId ? 'self' : ancestors.has(id) ? 'ancestor' : 'descendant')
  const build = (id, depth) => {
    if (depth > MAX_TREE_DEPTH) {
      throw new LineageError(`血缘深度超过 ${MAX_TREE_DEPTH} 层：${id}`, LINEAGE_DEPTH_CODE)
    }
    const edge = byChild.get(id) ?? null
    return {
      id,
      name: nameOf(id),
      prompt: edge?.prompt ?? null,
      forkedAt: edge?.forkedAt ?? null,
      status: edge?.status ?? 'active',
      mergedAt: edge?.mergedAt ?? null,
      role: roleOf(id),
      children: (childrenByParent.get(id) ?? []).map(row => build(row.childRoomId, depth + 1)),
    }
  }
  return build(rootId, 0)
}

/** Build lineage, direct children and the whole connected subtree from SQLite. */
export async function buildTree(dbPath, roomId, options = {}) {
  assertRoomId(roomId, 'roomId')
  const names = options?.names instanceof Map
    ? options.names
    : new Map(Object.entries(options?.names ?? {}))
  const nameOf = id => names.get(id) || id
  const db = await openDb(dbPath)
  try {
    // Report PRAGMA values from the same connection used for the query.
    const connection = connectionPragma(db)
    const rows = db.prepare(SELECT_ALL_EDGES).all().map(rowToEdge)
    const selfEdge = rows.find(row => row.childRoomId === roomId) ?? null
    const hasParent = Boolean(selfEdge && selfEdge.parentRoomId)
    const parentRoomId = hasParent ? selfEdge.parentRoomId : null
    const parentName = hasParent ? nameOf(parentRoomId) : null
    // Reject corrupt graphs rather than silently truncating the merge order.
    const projection = hasParent
      ? mergeProjection(lineageUp(rows, roomId), nameOf)
      : {
          direction: 'leaf-to-root',
          leafRoomId: roomId,
          rootRoomId: roomId,
          layerCount: 1,
          mergeOrder: [],
          mergeSteps: [],
        }
    const groups = rows
      .filter(row => row.parentRoomId === roomId)
      .map(row => ({
        childRoomId: row.childRoomId,
        parentRoomId: row.parentRoomId,
        parentName: nameOf(roomId),
        childName: nameOf(row.childRoomId),
        forkedAt: row.forkedAt ?? null,
        prompt: row.prompt,
        status: row.status,
        mergedAt: row.mergedAt,
        pending: 0,
        conflicts: 0,
      }))
    const subtree = buildSubtree(rows, roomId, nameOf)
    return {
      ok: true,
      verb: 'tree',
      implemented: true,
      ready: true,
      roomId,
      name: nameOf(roomId),
      hasParent,
      parentRoomId,
      parentName,
      groups,
      subtree,
      direction: projection.direction,
      leafRoomId: projection.leafRoomId,
      rootRoomId: projection.rootRoomId,
      layerCount: projection.layerCount,
      mergeOrder: projection.mergeOrder,
      mergeSteps: projection.mergeSteps,
      partial: false,
      inspected: rows.length,
      failed: 0,
      skipped: 0,
      total: rows.length,
      truncated: false,
      groupsComplete: true,
      connectionPragma: {
        busy_timeout: connection.busyTimeout,
        journal_mode: connection.journalMode,
        user_version: connection.userVersion,
        pid: connection.pid,
      },
    }
  } finally {
    db.close()
  }
}
