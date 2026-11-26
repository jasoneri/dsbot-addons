/**
 * JSON persistence for independent todo scopes.
 *
 * The only persistence root is config.dataPath, derived from profileContext.home
 * by cordis.patch.yml. Missing or non-absolute configuration is an explicit
 * error; this module never falls back to host state or shared memory files.
 *
 * Each scopes/<scopeKey>.json file contains:
 *   { rev: number, items: [{ id, text, done, order, actor, source,
 *                            createdAt, updatedAt }] }
 * Revisions start at 0 and advance once per successful mutation. Every scope
 * has its own serial mutation queue, revision counter and debounced flush.
 * Atomic temporary-file rename prevents partially written JSON, and flushNow()
 * waits until the current in-memory state is durable.
 *
 * An omitted scope selects global. migrateLegacyFile() moves the legacy single
 * todos.json to scopes/global.json once and retains a timestamped backup.
 *
 * @module dsbot-todolist/store
 */

/** Exactly the eight per-item fields the contract allows. */
const ITEM_FIELDS = Object.freeze(['id', 'text', 'done', 'order', 'actor', 'source', 'createdAt', 'updatedAt'])

/** Loud-config rule: no home fallback, no relative path. */
const isAbsolutePosixPath = root => typeof root === 'string' && root.startsWith('/')

export function resolveDataPath(config) {
  const dataPath = config == null ? undefined : config.dataPath
  if (!isAbsolutePosixPath(dataPath) || dataPath.trim() === '') {
    throw new Error('dataPath 未注入：需要宿主 profileContext.home 派生的绝对路径（/data/dsbot-todolist/todos.json）')
  }
  return dataPath
}

/** Clients without an explicit scope share the global store. */
export const DEFAULT_SCOPE = 'global'

/**
 * Scope keys become file names: alnum start, then [A-Za-z0-9._-], ≤64 chars.
 * No slash, no leading separator — path traversal is impossible by grammar,
 * not by filtering.
 */
export const SCOPE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

export function isValidScopeKey(scope) {
  return typeof scope === 'string' && SCOPE_RE.test(scope)
}

/**
 * One-time, idempotent legacy migration: move the pre-multi-scope single
 * todos.json into scopes/global.json. Re-entry is detected by the target
 * file already existing (then the legacy file, if any, is left untouched).
 * A .bak-<timestamp> copy is kept for rollback before the same-volume rename.
 */
export async function migrateLegacyFile(dataPath) {
  const fs = await import('node:fs/promises')
  const path = await import('node:path')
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

/**
 * Lazily creates one Store per scope key. Each Store keeps its own serial
 * queue, rev and debounced flush; scopes never share state, so writes to
 * different scopes cannot contend on one CAS counter.
 */
export class ScopedStores {
  #dataPath
  #byScope = new Map()   // scope -> pending promise while loading (single-flight)
  #settled = new Map()   // scope -> the one Store instance, once loaded

  constructor(dataPath) {
    this.#dataPath = resolveDataPath({ dataPath })
  }

  get dataPath() { return this.#dataPath }

  /** Loaded Store of `scope` (single-flight); a bad key is a loud error. */
  async ensure(scope) {
    if (!isValidScopeKey(scope)) {
      throw new Error(`scope 非法：${String(scope)}（需匹配 ${SCOPE_RE}）`)
    }
    // Single-flight: the Map holds the *promise*, inserted synchronously before
    // the first await, so concurrent first requests for one scope can never
    // build two Stores (two rev counters, two serial queues = broken CAS).
    let pending = this.#byScope.get(scope)
    if (pending === undefined) {
      pending = (async () => {
        const path = await import('node:path')
        const file = path.join(path.dirname(this.#dataPath), 'scopes', `${scope}.json`)
        const store = new Store(file)
        await store.load()
        this.#settled.set(scope, store)
        return store
      })()
      this.#byScope.set(scope, pending)
      // A failed load must not poison the slot: drop it so the next request retries.
      pending.catch(() => {
        if (this.#byScope.get(scope) === pending) {
          this.#byScope.delete(scope)
          this.#settled.delete(scope)
        }
      })
    }
    return pending
  }

  /** Already-loaded Store or null (never touches disk, never waits). */
  peek(scope) { return this.#settled.get(scope) ?? null }
}

export class Store {
  #dataPath
  #state = { rev: 0, items: [] }
  #flushTimer = null
  #runner = null      // the single in-flight flush promise (concurrent callers join it)
  #pending = false
  #tail = Promise.resolve()

  constructor(dataPath) {
    this.#dataPath = resolveDataPath({ dataPath })
  }

  get dataPath() { return this.#dataPath }
  get rev() { return this.#state.rev }
  get items() { return this.#state.items }

  /** Read from disk at boot. Missing file = fresh {rev:0,items:[]}. */
  async load() {
    this.#state = await loadJson(this.#dataPath)
    return this.#state
  }

  /**
   * Serialize one mutation through the single-process queue, then schedule a
   * debounced flush. `mutate(rev, items)` must be pure and synchronous; it
   * returns the next state or null to reject (stale rev).
   */
  async mutate(mutate) {
    const run = this.#tail.then(() => {
      const next = mutate(this.#state.rev, this.#state.items)
      if (next === null) return { applied: false, rev: this.#state.rev, items: this.#state.items }
      this.#state = next
      this.#scheduleFlush()
      return { applied: true, rev: this.#state.rev, items: this.#state.items }
    })
    // A rejected mutation must not poison the queue for later writers.
    this.#tail = run.catch(() => {})
    return run
  }

  #scheduleFlush() {
    this.#pending = true
    if (this.#flushTimer !== null || this.#runner !== null) return
    this.#flushTimer = setTimeout(() => {
      this.#flushTimer = null
      void this.#runFlush()
    }, 250)
  }

  /**
   * Exactly one flush runner per Store. Concurrent callers await the SAME
   * runner, so a caller can never observe "returned but not yet on disk":
   * `#pending` is set before joining, and the runner loops until it is clear.
   */
  #runFlush() {
    if (this.#runner !== null) return this.#runner
    const run = (async () => {
      try {
        while (this.#pending) {
          this.#pending = false
          await saveJson(this.#dataPath, this.#state)
        }
      } finally {
        this.#runner = null
      }
      // Anything scheduled after the last loop check gets its own timer round.
      if (this.#pending && this.#flushTimer === null) this.#scheduleFlush()
    })()
    this.#runner = run
    return run
  }

  /**
   * Await quiet disk state. Resolves only once the bytes of the current state
   * have landed — if a debounced flush is already writing, it joins that run
   * and (because `#pending` was set first) waits for the write that includes
   * this state, not the earlier one.
   */
  async flushNow() {
    if (this.#flushTimer !== null) { clearTimeout(this.#flushTimer); this.#flushTimer = null }
    this.#pending = true
    await this.#runFlush()
  }
}

/**
 * Validate the structural shape of persisted items. Malformed disk data is a
 * loud error, never a silent reset. PUT performs the stricter lexical checks
 * (ID grammar and Unicode code-point text cap) at the request boundary.
 * @returns {string|null} Chinese reason on failure, null when structurally ok.
 */
export function validateItemShape(item) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return 'item 必须是对象'
  if (typeof item.id !== 'string' || item.id.length < 1 || item.id.length > 64) return 'id 非法'
  if (typeof item.text !== 'string' || item.text.length < 1) return 'text 非法'
  if (typeof item.done !== 'boolean') return 'done 非法'
  if (typeof item.order !== 'number' || !Number.isFinite(item.order)) return 'order 非法'
  for (const key of ['actor', 'source', 'createdAt', 'updatedAt']) {
    if (typeof item[key] !== 'string' || item[key].trim() === '') return `${key} 非法`
  }
  return null
}

/** Missing file = fresh state; malformed file = loud error, no silent reset. */
export async function loadJson(dataPath) {
  const { readFile } = await import('node:fs/promises')
  let raw
  try {
    raw = await readFile(dataPath, 'utf8')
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
    if (reason !== null) {
      throw new Error(`todos.json item[${i}] 结构非法：${reason}（${dataPath}）`)
    }
  }
  return data
}

/** Atomic write: mkdir -p the parent, write tmp, rename over the target. */
export async function saveJson(dataPath, data) {
  const fs = await import('node:fs/promises')
  const path = await import('node:path')
  const dir = path.dirname(dataPath)
  await fs.mkdir(dir, { recursive: true })
  const tmp = path.join(dir, `.${path.basename(dataPath)}.tmp`)
  const body = JSON.stringify(data, null, 2) + '\n'
  await fs.writeFile(tmp, body, 'utf8')
  await fs.rename(tmp, dataPath)
}

/** Object with exactly the contract's per-item keys, in contract order. */
export function shapeItem(item) {
  const shaped = {}
  for (const key of ITEM_FIELDS) shaped[key] = item[key]
  return shaped
}
