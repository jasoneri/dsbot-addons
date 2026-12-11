/**
 * SQLite persistence for scoped todos, their capture snapshots and the
 * incremental watermark that bounds each capture window.
 *
 * The database lives beside the legacy JSON data path:
 *
 *   config.dataPath = <profile>/data/dsbot-todolist/todos.json
 *   database        = <profile>/data/dsbot-todolist/todos.sqlite
 *
 * config.dbPath may override the derived location. Every connection sets
 * busy_timeout, WAL, synchronous=NORMAL and foreign_keys=ON before the schema
 * version is inspected, so concurrent readers never see a half-applied write.
 *
 * All mutations run inside BEGIN IMMEDIATE, which serializes writers across
 * processes. The module is host-only and dynamically imports node:sqlite on
 * first use, accepting either `Database` or `DatabaseSync` (Node 22.13–26+).
 *
 * One-time, idempotent migration imports the pre-SQLite `scopes/*.json` files
 * in a single transaction and archives the directory afterwards. Malformed
 * JSON is a loud error: data is never silently dropped.
 *
 * @module dsbot-todolist/db
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_SCOPE, SCOPE_RE, shapeItem, validateItemShape } from './limits.js'
import { isAnyHostAbsolutePath } from '../shared/abs-path.js'

/** Schema version stored in PRAGMA user_version. */
export const DB_SCHEMA_VERSION = 1

/** Derived database file name beside the legacy todos.json. */
export const DB_FILE_NAME = 'todos.sqlite'

/** Upper bound for one stored snapshot; larger payloads are trimmed. */
export const MAX_CONTEXT_BYTES = 8 * 1024

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS scopes (
  scope              TEXT PRIMARY KEY,
  rev                INTEGER NOT NULL DEFAULT 0,
  watermark_msg_id   TEXT,
  watermark_seq      INTEGER,
  watermark_at       TEXT,
  updated_at         TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS todos (
  scope              TEXT NOT NULL REFERENCES scopes(scope) ON DELETE CASCADE,
  id                 TEXT NOT NULL,
  text               TEXT NOT NULL,
  done               INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  sort_order         REAL NOT NULL DEFAULT 0,
  actor              TEXT NOT NULL,
  source             TEXT NOT NULL,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  kind               TEXT NOT NULL DEFAULT 'manual',
  resume_count       INTEGER NOT NULL DEFAULT 0,
  last_resumed_at    TEXT,
  last_resume_req_id TEXT,
  PRIMARY KEY (scope, id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_todos_scope_order ON todos (scope, done, sort_order);
CREATE TABLE IF NOT EXISTS todo_contexts (
  scope               TEXT NOT NULL,
  todo_id             TEXT NOT NULL,
  schema_version      INTEGER NOT NULL DEFAULT 1,
  context_json        TEXT NOT NULL,
  source_room_id      TEXT,
  source_msg_id       TEXT,
  source_seq          INTEGER,
  source_turn         INTEGER,
  anchor_needles_json TEXT,
  captured_at         TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  PRIMARY KEY (scope, todo_id),
  FOREIGN KEY (scope, todo_id) REFERENCES todos(scope, id) ON DELETE CASCADE
) STRICT;
`

/** Loud-config rule: any-host absolute path (POSIX, drive letter, UNC) or nothing. */
const isAbsolutePosixPath = isAnyHostAbsolutePath

/**
 * Resolve the SQLite file. An explicit config.dbPath wins; otherwise the
 * database sits beside the configured legacy todos.json.
 */
export function resolveDbPath(config) {
  const explicit = config == null ? undefined : config.dbPath
  if (explicit !== undefined && explicit !== null && String(explicit).trim() !== '') {
    if (!isAbsolutePosixPath(String(explicit))) {
      throw new Error('dbPath 未注入：必须是绝对路径（/data/dsbot-todolist/todos.sqlite）')
    }
    return String(explicit)
  }
  const dataPath = config == null ? undefined : config.dataPath
  if (!isAbsolutePosixPath(dataPath)) {
    throw new Error('dataPath 未注入：需要宿主 profileContext.home 派生的绝对路径（/data/dsbot-todolist/todos.json）')
  }
  return path.join(path.dirname(dataPath), DB_FILE_NAME)
}

/** Run fn inside BEGIN IMMEDIATE, rolling back on any throw. */
export function withImmediateTx(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    try { db.exec('ROLLBACK') } catch { /* the original error is authoritative */ }
    throw error
  }
}

/**
 * Open SQLite, apply the connection PRAGMAs and initialize the schema inside
 * BEGIN IMMEDIATE. The caller owns the returned handle and must close it.
 */
export async function openDb(dbPath) {
  if (!isAbsolutePosixPath(dbPath)) {
    throw new Error('dbPath 未注入：需要宿主 profileContext.home 派生的绝对路径')
  }
  await fs.mkdir(path.dirname(dbPath), { recursive: true })
  const sqlite = await import('node:sqlite')
  const DatabaseCtor = sqlite.Database ?? sqlite.DatabaseSync ?? sqlite.default?.Database ?? sqlite.default?.DatabaseSync
  if (typeof DatabaseCtor !== 'function') throw new Error('node:sqlite 未提供 Database/DatabaseSync')
  const db = new DatabaseCtor(dbPath)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA synchronous = NORMAL')
    db.exec('PRAGMA foreign_keys = ON')
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
    if (version > DB_SCHEMA_VERSION) {
      throw new Error(`todos.sqlite schema 版本 ${version} 高于本插件支持的 ${DB_SCHEMA_VERSION}`)
    }
    if (version < DB_SCHEMA_VERSION) {
      withImmediateTx(db, () => {
        const current = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
        if (current < DB_SCHEMA_VERSION) {
          db.exec(SCHEMA_DDL)
          db.exec(`PRAGMA user_version = ${DB_SCHEMA_VERSION}`)
        }
      })
    }
    return db
  } catch (error) {
    try { db.close() } catch { /* keep the original failure */ }
    throw error
  }
}

/**
 * Validate the structural shape of a persisted item. Malformed data is a loud
 * error; the request boundary applies stricter lexical checks.
 * @returns {string|null} Chinese reason on failure, null when structurally ok.
 */
const rowToItem = row => shapeItem({
  id: row.id,
  text: row.text,
  done: Number(row.done) === 1,
  order: Number(row.sort_order),
  actor: row.actor,
  source: row.source,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

/** Current revision, items and watermark for one scope. */
export function readScope(db, scope) {
  const head = db.prepare(
    'SELECT rev, watermark_msg_id, watermark_seq, watermark_at FROM scopes WHERE scope = ?',
  ).get(scope)
  const rows = db.prepare(
    'SELECT id, text, done, sort_order, actor, source, created_at, updated_at FROM todos WHERE scope = ? ORDER BY done, sort_order, created_at, id',
  ).all(scope)
  return {
    rev: head ? Number(head.rev) : 0,
    items: rows.map(rowToItem),
    watermark: head && head.watermark_seq != null
      ? {
          msgId: head.watermark_msg_id == null ? null : String(head.watermark_msg_id),
          seq: Number(head.watermark_seq),
          at: head.watermark_at == null ? null : String(head.watermark_at),
        }
      : null,
  }
}

/** Replace one scope's item set and revision atomically. */
function applyScope(db, scope, items, rev, nowIso) {
  db.prepare(
    `INSERT INTO scopes (scope, rev, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(scope) DO UPDATE SET rev = excluded.rev, updated_at = excluded.updated_at`,
  ).run(scope, rev, nowIso)
  if (items.length === 0) {
    db.prepare('DELETE FROM todos WHERE scope = ?').run(scope)
  } else {
    const placeholders = items.map(() => '?').join(',')
    db.prepare(`DELETE FROM todos WHERE scope = ? AND id NOT IN (${placeholders})`)
      .run(scope, ...items.map(item => item.id))
  }
  const upsert = db.prepare(
    `INSERT INTO todos (scope, id, text, done, sort_order, actor, source, created_at, updated_at, kind, resume_count, last_resumed_at, last_resume_req_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 0, NULL, NULL)
     ON CONFLICT(scope, id) DO UPDATE SET
       text = excluded.text,
       done = excluded.done,
       sort_order = excluded.sort_order,
       actor = excluded.actor,
       source = excluded.source,
       updated_at = excluded.updated_at`,
  )
  for (const item of items) {
    upsert.run(
      scope,
      item.id,
      item.text,
      item.done ? 1 : 0,
      Number(item.order) || 0,
      item.actor,
      item.source,
      item.createdAt,
      item.updatedAt,
    )
  }
}

/**
 * Run a CAS mutation inside one immediate transaction. `mutate(rev, items)`
 * must be synchronous; returning null rejects the write with the current
 * revision, matching the PUT 409 contract.
 */
export function mutateScope(db, scope, mutate, nowIso) {
  return withImmediateTx(db, () => {
    const state = readScope(db, scope)
    const next = mutate(state.rev, state.items)
    if (next === null || next === undefined) {
      return { applied: false, rev: state.rev, items: state.items }
    }
    if (next.unchanged) {
      return { applied: true, unchanged: true, rev: state.rev, items: state.items.map(shapeItem) }
    }
    applyScope(db, scope, next.items, next.rev, nowIso)
    return { applied: true, rev: next.rev, items: next.items.map(shapeItem) }
  })
}

/** Persist the incremental watermark inside the caller's transaction. */
function applyWatermark(db, scope, watermark, nowIso) {
  db.prepare(
    `INSERT INTO scopes (scope, rev, watermark_msg_id, watermark_seq, watermark_at, updated_at)
     VALUES (?, 0, ?, ?, ?, ?)
     ON CONFLICT(scope) DO UPDATE SET
       watermark_msg_id = excluded.watermark_msg_id,
       watermark_seq = excluded.watermark_seq,
       watermark_at = excluded.watermark_at`,
  ).run(scope, watermark?.msgId ?? null, watermark?.seq ?? null, watermark?.at ?? null, nowIso)
}

/** Persist the incremental watermark without touching revision or items. */
export function setWatermark(db, scope, watermark, nowIso) {
  withImmediateTx(db, () => applyWatermark(db, scope, watermark, nowIso))
}

/** Serialize one snapshot, trimming it to the storage ceiling if necessary. */
export function serializeContext(context) {
  let body = JSON.stringify(context)
  if (Buffer.byteLength(body, 'utf8') > MAX_CONTEXT_BYTES) {
    const trimmed = { ...context }
    for (const key of ['artifacts', 'constraints', 'completed']) {
      if (Array.isArray(trimmed[key])) trimmed[key] = trimmed[key].slice(0, 2)
    }
    body = JSON.stringify(trimmed)
  }
  return body
}

/** Insert or replace the snapshot attached to one todo. */
export function putContextRow(db, scope, todoId, context, evidence, nowIso) {
  const anchors = Array.isArray(evidence?.anchorNeedles) ? evidence.anchorNeedles : []
  db.prepare(
    `INSERT INTO todo_contexts (scope, todo_id, schema_version, context_json, source_room_id, source_msg_id, source_seq, source_turn, anchor_needles_json, captured_at, updated_at)
     VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(scope, todo_id) DO UPDATE SET
       context_json = excluded.context_json,
       source_room_id = excluded.source_room_id,
       source_msg_id = excluded.source_msg_id,
       source_seq = excluded.source_seq,
       source_turn = excluded.source_turn,
       anchor_needles_json = excluded.anchor_needles_json,
       updated_at = excluded.updated_at`,
  ).run(
    scope,
    todoId,
    serializeContext(context),
    evidence?.roomId ?? scope,
    evidence?.sourceMsgId ?? null,
    Number.isFinite(evidence?.sourceSeq) ? evidence.sourceSeq : null,
    Number.isFinite(evidence?.sourceTurn) ? evidence.sourceTurn : null,
    JSON.stringify(anchors),
    nowIso,
    nowIso,
  )
}

/** Snapshots for one scope, keyed by todo id, with per-item metadata. */
export function getContexts(db, scope) {
  const rows = db.prepare(
    `SELECT c.todo_id, c.context_json, c.source_turn, c.anchor_needles_json,
            t.kind, t.resume_count, t.last_resumed_at
       FROM todo_contexts c
       JOIN todos t ON t.scope = c.scope AND t.id = c.todo_id
      WHERE c.scope = ?`,
  ).all(scope)
  const out = {}
  for (const row of rows) {
    let snapshot
    try { snapshot = JSON.parse(row.context_json) } catch { continue }
    if (snapshot === null || typeof snapshot !== 'object') continue
    let anchors = []
    try {
      const parsed = JSON.parse(row.anchor_needles_json ?? '[]')
      if (Array.isArray(parsed)) anchors = parsed.filter(value => typeof value === 'string' && value)
    } catch { /* a damaged anchor list only disables jump-to-source */ }
    out[String(row.todo_id)] = {
      ...snapshot,
      meta: {
        kind: String(row.kind ?? 'manual'),
        resumeCount: Number(row.resume_count ?? 0),
        lastResumedAt: row.last_resumed_at == null ? null : String(row.last_resumed_at),
        sourceTurn: row.source_turn == null ? null : Number(row.source_turn),
        anchorNeedles: anchors,
      },
    }
  }
  return out
}

/**
 * Atomically append one captured todo, its snapshot and the advanced
 * watermark. A repeated capture for the same window resolves to a no-op.
 */
export function insertCapturedTodo(db, scope, { item, context, evidence, watermark }, nowIso) {
  return withImmediateTx(db, () => {
    const state = readScope(db, scope)
    const exists = state.items.some(existing => existing.id === item.id)
    if (exists) {
      applyWatermark(db, scope, watermark, nowIso)
      return { applied: false, rev: state.rev, items: state.items }
    }
    const order = state.items.reduce((max, existing) => Math.max(max, Number(existing.order) || 0), 0) + 1
    db.prepare(
      `INSERT INTO scopes (scope, rev, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(scope) DO UPDATE SET rev = excluded.rev, updated_at = excluded.updated_at`,
    ).run(scope, state.rev + 1, nowIso)
    db.prepare(
      `INSERT INTO todos (scope, id, text, done, sort_order, actor, source, created_at, updated_at, kind, resume_count, last_resumed_at, last_resume_req_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL)`,
    ).run(
      scope,
      item.id,
      item.text,
      item.done ? 1 : 0,
      order,
      item.actor,
      item.source,
      nowIso,
      nowIso,
      item.kind ?? 'manual',
    )
    putContextRow(db, scope, item.id, context, evidence, nowIso)
    applyWatermark(db, scope, watermark, nowIso)
    const saved = shapeItem({
      id: item.id,
      text: item.text,
      done: item.done,
      order,
      actor: item.actor,
      source: item.source,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    return { applied: true, rev: state.rev + 1, items: [...state.items, saved] }
  })
}

/** Record one resume hand-off without touching text, done or revision. */
export function markResumed(db, scope, { id, requestId }, nowIso) {
  return withImmediateTx(db, () => {
    const row = db.prepare('SELECT id FROM todos WHERE scope = ? AND id = ?').get(scope, id)
    if (!row) return { found: false }
    db.prepare(
      `UPDATE todos
          SET resume_count = resume_count + 1,
              last_resumed_at = ?,
              last_resume_req_id = ?
        WHERE scope = ? AND id = ?`,
    ).run(nowIso, requestId ?? null, scope, id)
    const meta = db.prepare(
      'SELECT resume_count, last_resumed_at, last_resume_req_id FROM todos WHERE scope = ? AND id = ?',
    ).get(scope, id)
    return {
      found: true,
      meta: {
        resumeCount: Number(meta.resume_count ?? 0),
        lastResumedAt: meta.last_resumed_at == null ? null : String(meta.last_resumed_at),
        lastResumeRequestId: meta.last_resume_req_id == null ? null : String(meta.last_resume_req_id),
      },
    }
  })
}

/**
 * One-time import of `scopes/*.json` into an empty database. All scopes are
 * validated before the transaction starts; a malformed file aborts loudly with
 * nothing written. The directory is archived afterwards.
 */
export async function migrateJsonScopes(db, dataPath) {
  const scopesDir = path.join(path.dirname(dataPath), 'scopes')
  const count = Number(db.prepare('SELECT COUNT(*) AS n FROM todos').get()?.n ?? 0)
  if (count > 0) return { migrated: false, reason: 'db-not-empty' }
  let entries
  try {
    entries = await fs.readdir(scopesDir, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return { migrated: false, reason: 'no-json-scopes' }
    throw error
  }
  const sources = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const scope = entry.name.slice(0, -'.json'.length)
    if (!SCOPE_RE.test(scope)) continue
    const file = path.join(scopesDir, entry.name)
    let parsed
    try {
      parsed = JSON.parse(await fs.readFile(file, 'utf8'))
    } catch (error) {
      throw new Error(`scopes/${entry.name} 不是合法 JSON，拒绝静默丢弃：${error?.message ?? error}`)
    }
    if (parsed === null || typeof parsed !== 'object' || typeof parsed.rev !== 'number' || !Array.isArray(parsed.items)) {
      throw new Error(`scopes/${entry.name} 结构非法：rev 必须是数字、items 必须是数组`)
    }
    for (let index = 0; index < parsed.items.length; index += 1) {
      const reason = validateItemShape(parsed.items[index])
      if (reason !== null) throw new Error(`scopes/${entry.name} item[${index}] 结构非法：${reason}`)
    }
    sources.push({ scope, rev: parsed.rev, items: parsed.items })
  }
  if (sources.length === 0) return { migrated: false, reason: 'no-json-scopes' }

  const nowIso = new Date().toISOString()
  withImmediateTx(db, () => {
    for (const source of sources) {
      db.prepare(
        `INSERT INTO scopes (scope, rev, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(scope) DO UPDATE SET rev = excluded.rev, updated_at = excluded.updated_at`,
      ).run(source.scope, source.rev, nowIso)
      for (const item of source.items) {
        db.prepare(
          `INSERT INTO todos (scope, id, text, done, sort_order, actor, source, created_at, updated_at, kind, resume_count, last_resumed_at, last_resume_req_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 0, NULL, NULL)`,
        ).run(
          source.scope,
          item.id,
          item.text,
          item.done ? 1 : 0,
          Number(item.order) || 0,
          item.actor,
          item.source,
          item.createdAt,
          item.updatedAt,
        )
      }
    }
    const imported = Number(db.prepare('SELECT COUNT(*) AS n FROM todos').get()?.n ?? 0)
    const expected = sources.reduce((sum, source) => sum + source.items.length, 0)
    if (imported !== expected) throw new Error(`迁移校验失败：写入 ${imported} 条 ≠ 期望 ${expected} 条`)
  })

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = path.join(path.dirname(scopesDir), `scopes.json-backup-${stamp}`)
  await fs.rename(scopesDir, backup)
  return { migrated: true, scopes: sources.map(source => source.scope), items: sources.reduce((sum, s) => sum + s.items.length, 0), backup }
}

/**
 * One-time, idempotent legacy migration of the pre-multi-scope single
 * todos.json into scopes/global.json. Re-entry is detected by the target file
 * already existing. A timestamped backup is kept for rollback.
 */
export async function migrateLegacyFile(dataPath) {
  const scopesDir = path.join(path.dirname(dataPath), 'scopes')
  const target = path.join(scopesDir, `${DEFAULT_SCOPE}.json`)
  try {
    await fs.access(target)
    return { migrated: false, reason: 'target-exists', target }
  } catch { /* target absent: continue */ }
  let bytes
  try {
    bytes = (await fs.readFile(dataPath)).length
  } catch (error) {
    if (error?.code === 'ENOENT') return { migrated: false, reason: 'no-legacy', target }
    throw error
  }
  await fs.mkdir(scopesDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = `${dataPath}.bak-${stamp}`
  await fs.copyFile(dataPath, backup)
  await fs.rename(dataPath, target)
  return { migrated: true, from: dataPath, to: target, backup, bytes }
}

/** Missing file = fresh state; malformed file = loud error, no silent reset. */
export async function loadJson(dataPath) {
  let raw
  try {
    raw = await fs.readFile(dataPath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { rev: 0, items: [] }
    throw error
  }
  const data = JSON.parse(raw)
  if (typeof data?.rev !== 'number' || !Number.isFinite(data.rev) || !Array.isArray(data?.items)) {
    throw new Error(`todos.json 结构非法：rev 必须是有限数字、items 必须是数组（${dataPath}）`)
  }
  for (let i = 0; i < data.items.length; i += 1) {
    const reason = validateItemShape(data.items[i])
    if (reason !== null) throw new Error(`todos.json item[${i}] 结构非法：${reason}（${dataPath}）`)
  }
  return data
}

/** Inspect schema and connection PRAGMAs through the production open path. */
export async function probeDb(dbPath) {
  const db = await openDb(dbPath)
  try {
    const busyTimeout = Number(db.prepare('PRAGMA busy_timeout').get()?.timeout ?? 0)
    const journalMode = String(db.prepare('PRAGMA journal_mode').get()?.journal_mode ?? '')
    const synchronous = Number(db.prepare('PRAGMA synchronous').get()?.synchronous ?? -1)
    const foreignKeys = Number(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys ?? 0)
    const userVersion = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
    const tables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    ).all().map(row => row.name)
    return { dbPath, busyTimeout, journalMode, synchronous, foreignKeys, userVersion, tables }
  } finally {
    db.close()
  }
}

/** Checkpoint the WAL and close a handle without masking earlier failures. */
export function closeDb(db) {
  if (!db) return
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)') } catch { /* best effort on unload */ }
  try { db.close() } catch { /* already closed */ }
}
