/**
 * Scope store facade over the SQLite ledger.
 *
 * The public API keeps the pre-SQLite shape for the browser client:
 *
 *   GET  {ok, scope, rev, items}                    (optionally with `contexts`)
 *   PUT  {rev, items} -> compare-and-swap, 409 stale
 *
 * Each scope keeps an independent revision counter, and every mutation runs in
 * one BEGIN IMMEDIATE transaction, so two windows editing the same scope
 * serialize instead of interleaving. Unlike the old debounced JSON writer, a
 * successful PUT is already durable when the response is written: SQLite's WAL
 * commit is the flush.
 *
 * `flushNow()` is kept as a no-op that resolves after the last mutation, so
 * callers written against the JSON store keep their ordering guarantee.
 *
 * @module dsbot-todolist/store
 */
import { DEFAULT_SCOPE, SCOPE_RE, isValidScopeKey, shapeItem, validateItemShape } from './limits.js'
import {
  closeDb,
  getContexts,
  loadJson,
  markResumed,
  migrateJsonScopes,
  migrateLegacyFile,
  mutateScope,
  openDb,
  readScope,
  resolveDbPath,
} from './db.js'

export { DEFAULT_SCOPE, SCOPE_RE, isValidScopeKey, shapeItem, validateItemShape, loadJson, migrateLegacyFile, markResumed }

/**
 * Loaded database plus the helpers one request needs. A single handle per
 * process is enough: SQLite serializes writers with BEGIN IMMEDIATE, and the
 * WAL keeps readers from blocking on the current writer.
 */
export class TodoDatabase {
  #db
  #dbPath
  #tail = Promise.resolve()

  constructor(db, dbPath) {
    this.#db = db
    this.#dbPath = dbPath
  }

  get db() { return this.#db }
  get dbPath() { return this.#dbPath }

  /** Current revision, items and watermark for `scope`. */
  read(scope) {
    if (!isValidScopeKey(scope)) throw new Error(`scope 非法：${String(scope)}（需匹配 ${SCOPE_RE}）`)
    return readScope(this.#db, scope)
  }

  /** Snapshots keyed by todo id, each with its kind and resume metadata. */
  contexts(scope) {
    if (!isValidScopeKey(scope)) throw new Error(`scope 非法：${String(scope)}（需匹配 ${SCOPE_RE}）`)
    return getContexts(this.#db, scope)
  }

  /** Serialize one CAS mutation through the process-wide tail. */
  async mutate(scope, mutate, nowIso = new Date().toISOString()) {
    if (!isValidScopeKey(scope)) throw new Error(`scope 非法：${String(scope)}（需匹配 ${SCOPE_RE}）`)
    const run = this.#tail.then(() => mutateScope(this.#db, scope, mutate, nowIso))
    this.#tail = run.catch(() => {})
    return run
  }

  /** Already committed: resolves once the in-flight mutation settles. */
  async flushNow() {
    await this.#tail
  }

  /** Checkpoint the WAL and close; safe to call more than once. */
  close() {
    closeDb(this.#db)
    this.#db = null
  }
}

/**
 * Lazy, single-flight database binding.
 *
 * On first use it performs, in order: the legacy single-file move, the schema
 * open, and the one-time JSON-scope import. A failure is reported per request
 * (loudly) and never prevents the host profile from starting.
 */
export class ScopedStores {
  #dataPath
  #config
  #pending = null
  #settled = null

  constructor(dataPathOrConfig) {
    this.#config = typeof dataPathOrConfig === 'string'
      ? { dataPath: dataPathOrConfig }
      : (dataPathOrConfig ?? {})
    this.#dataPath = this.#config.dataPath
  }

  get dataPath() { return this.#dataPath }

  /** The open database, loading it if this is the first call. */
  async ensure() {
    if (this.#pending === null) {
      const pending = (async () => {
        const dbPath = resolveDbPath(this.#config)
        await migrateLegacyFile(this.#dataPath)
        const db = await openDb(dbPath)
        try {
          await migrateJsonScopes(db, this.#dataPath)
        } catch (error) {
          closeDb(db)
          throw error
        }
        const database = new TodoDatabase(db, dbPath)
        this.#settled = database
        return database
      })()
      this.#pending = pending
      // A failed load must not poison the slot: the next request retries.
      pending.catch(() => {
        if (this.#pending === pending) {
          this.#pending = null
          this.#settled = null
        }
      })
    }
    return this.#pending
  }

  /** Already-loaded database or null (never touches disk, never waits). */
  peek() { return this.#settled }

  /** Close the handle, if one was opened. */
  close() {
    if (this.#settled) this.#settled.close()
    this.#settled = null
    this.#pending = null
  }
}
