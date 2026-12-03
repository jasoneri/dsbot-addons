/**
 * Host-side store for the browser component switches of dsbot-addons.
 *
 * The three components (sidebar enhancements, group tree, and session
 * todolist) keep their own data files; this store records only whether each
 * component is enabled. It is deliberately small and file-based so a profile
 * can inspect or back it up without a database.
 *
 *   GET /api/dsbot-addons/components
 *     Returns {ok:true, rev, components}; a missing file starts at revision
 *     zero with every component enabled.
 *   PUT /api/dsbot-addons/components
 *     Requires a non-empty X-Dsbot-Addons-Actor header and {rev, components}.
 *     The patch merges only the keys it carries; unknown keys or non-boolean
 *     values return 400. A stale revision returns 409. Successful writes
 *     atomically replace the file before returning the incremented revision
 *     and the complete component map.
 *
 * The file lives at the profile-owned componentsPath injected by the root
 * cordis.patch.yml. A missing or relative path is reported per request; it
 * never falls back to a process home directory. The filesystem is first
 * touched by a request, so plugin activation remains inert.
 */

import { promises as fsp } from 'node:fs'
import path from 'node:path'

/** Component ids accepted by the store and the HTTP route. */
export const COMPONENT_KEYS = Object.freeze(['sidebarEnhance', 'groupTree', 'todolist'])

/** The SSE route that streams component switches and host liveness. */
export const COMPONENTS_EVENTS_ROUTE = '/api/dsbot-addons/components/events'

/** Effective defaults when a profile has not written the store yet. */
export const DEFAULT_COMPONENTS = Object.freeze({
  sidebarEnhance: true,
  groupTree: true,
  todolist: true,
})

/** Methods served on the components route. */
export const METHODS = Object.freeze(['GET', 'PUT'])

/**
 * PUT requires an explicit, non-empty actor identity. The browser sends
 * "user"; no default is substituted for a missing header.
 */
export const ACTOR_HEADER = 'x-dsbot-addons-actor'

/** Trust boundary: a hostile PUT must not burn unbounded memory. */
export const MAX_BODY_BYTES = 64 * 1024

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

const fail = (status, code, message) => json({ ok: false, error: { code, message } }, status)

/** Require a trimmed actor header; absent and blank values are rejected. */
export function validateActorValue(value) {
  if (typeof value !== 'string') return null
  const actor = value.trim()
  return actor === '' ? null : actor
}

/** componentsPath is mandatory and must be an absolute profile-owned path. */
export function resolveComponentsPath(config) {
  const componentsPath = config == null ? undefined : config.componentsPath
  if (typeof componentsPath !== 'string' || componentsPath.trim() === '' ||
      !path.isAbsolute(componentsPath)) {
    throw new Error('componentsPath 未注入：需要宿主 profileContext.home 派生的绝对路径（/data/dsbot-addons/components.json）')
  }
  return componentsPath
}

/**
 * Validate a partial component map. Returns a new object containing only the
 * known keys supplied by the caller, or null when the payload is malformed.
 * An empty object is valid and means "no switch changes".
 */
export function normalizeComponentsPatch(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out = {}
  for (const key of Object.keys(raw)) {
    if (!COMPONENT_KEYS.includes(key)) return null
    if (typeof raw[key] !== 'boolean') return null
    out[key] = raw[key]
  }
  return out
}

/** Complete map for a stored file: unknown keys are dropped, missing keys
 * keep their default so older stores stay readable. */
function normalizeStoredComponents(raw) {
  const components = { ...DEFAULT_COMPONENTS }
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of COMPONENT_KEYS) {
      if (typeof raw[key] === 'boolean') components[key] = raw[key]
    }
  }
  return components
}

/**
 * Plugin-owned JSON store, single-process serial queue (the cordis service is
 * the only writer). Every mutation writes tmp file + rename for atomicity;
 * the in-memory state is only replaced after the rename succeeds.
 */
export class ComponentsStore {
  constructor(dataPath) {
    this.dataPath = dataPath
    this.state = null
    this.chain = Promise.resolve()
  }

  async load() {
    if (this.state !== null) return this.state
    let raw
    try {
      raw = await fsp.readFile(this.dataPath, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') {
        this.state = { rev: 0, components: { ...DEFAULT_COMPONENTS } }
        return this.state
      }
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('components 文件不是合法 JSON：' + this.dataPath)
    }
    const revRaw = parsed == null ? undefined : parsed.rev
    const rev = typeof revRaw === 'number' && Number.isFinite(revRaw) && revRaw >= 0
      ? Math.floor(revRaw)
      : 0
    this.state = { rev, components: normalizeStoredComponents(parsed == null ? undefined : parsed.components) }
    return this.state
  }

  async writeAtomic(state) {
    await fsp.mkdir(path.dirname(this.dataPath), { recursive: true })
    const tmp = path.join(
      path.dirname(this.dataPath),
      '.' + path.basename(this.dataPath) + '.tmp')
    await fsp.writeFile(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8')
    await fsp.rename(tmp, this.dataPath)
  }

  /** Serialized CAS mutation: fn(rev, componentsClone) → {rev, components} | null. */
  mutate(fn) {
    const run = async () => {
      const cur = await this.load()
      const next = fn(cur.rev, { ...cur.components })
      if (next === null) return { applied: false, rev: cur.rev, components: cur.components }
      const state = { rev: next.rev, components: next.components }
      await this.writeAtomic(state)
      this.state = state
      return { applied: true, rev: state.rev, components: state.components }
    }
    const p = this.chain.then(run, run)
    this.chain = p.then(() => {}, () => {})
    return p
  }
}

/** PUT: merge envelope + CAS + actor gate. */
async function handlePut(store, request, onChanged) {
  // Validate the actor before reading the body. The identity is not persisted.
  const actor = validateActorValue(request.headers.get(ACTOR_HEADER))
  if (actor === null) {
    return fail(400, 'dsbot-addons/actor-required',
      `PUT 必须携带非空 ${ACTOR_HEADER} 头（身份必须显式声明，无默认值）`)
  }
  let rawBody
  try {
    rawBody = await request.text()
  } catch {
    return fail(400, 'dsbot-addons/body-invalid', 'PUT body 不可读')
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return fail(413, 'dsbot-addons/body-too-large', `PUT body 超过 ${MAX_BODY_BYTES} 字节上限`)
  }
  let body
  try {
    body = JSON.parse(rawBody)
  } catch {
    return fail(400, 'dsbot-addons/body-invalid', 'PUT body 必须是合法 JSON')
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return fail(400, 'dsbot-addons/body-invalid', 'PUT body 必须是 {rev, components} 对象')
  }
  const { rev, components } = body
  if (typeof rev !== 'number' || !Number.isFinite(rev) || rev < 0) {
    return fail(400, 'dsbot-addons/rev-invalid', 'rev 必须是非负数字')
  }
  const patch = normalizeComponentsPatch(components)
  if (patch === null) {
    return fail(400, 'dsbot-addons/components-invalid',
      'components 含未知键或非法值（仅支持 sidebarEnhance/groupTree/todolist 布尔值）')
  }
  const result = await store.mutate((curRev, current) => {
    if (rev !== curRev) return null
    return { rev: curRev + 1, components: { ...current, ...patch } }
  })
  if (!result.applied) {
    return fail(409, 'dsbot-addons/stale-rev',
      `客户端 rev ${rev} ≠ 服务端 rev ${result.rev}：请 GET 取最新基底后重放同一意图`)
  }
  if (typeof onChanged === 'function') {
    try { onChanged({ rev: result.rev, components: result.components }) } catch { /* listeners are isolated */ }
  }
  return json({ ok: true, rev: result.rev, components: result.components })
}

/**
 * Shared route factory: the store boots lazily on first request so a bad
 * config answers data-path-required per request instead of crashing at boot.
 *
 * onChanged, when supplied, runs once after a successful PUT has been written
 * and before the response returns. Callback errors are isolated and never
 * alter the PUT result. GET and every error path stay callback-free.
 */
export function makeComponentsHandler(config, { onChanged } = {}) {
  let storePromise = null
  const ensureStore = () => {
    if (storePromise === null) {
      storePromise = (async () => new ComponentsStore(resolveComponentsPath(config)))()
      storePromise.catch(() => {})
    }
    return storePromise
  }
  return async request => {
    let store
    try {
      store = await ensureStore()
    } catch (error) {
      return fail(500, 'dsbot-addons/data-path-required', String(error?.message ?? error))
    }
    try {
      if (request.method === 'GET') {
        const state = await store.load()
        return json({ ok: true, rev: state.rev, components: state.components })
      }
      if (request.method === 'PUT') return await handlePut(store, request, onChanged)
      return fail(404, 'dsbot-addons/method-not-allowed',
        `仅支持 ${METHODS.join('/')}（宿主对未注册方法本就 404）`)
    } catch (error) {
      return fail(500, 'dsbot-addons/store-error', String(error?.message ?? error))
    }
  }
}
