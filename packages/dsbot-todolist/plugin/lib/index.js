/**
 * Host routes and persistence boundary for session-scoped todo lists.
 *
 * Routes are registered through ctx.connection.fetch.register(...), so the
 * connection service owns authentication and Cordis removes them on unload.
 * The browser and server use revision-based compare-and-swap (CAS) writes:
 *
 *   GET  /api/dsbot-todolist/todos?scope=<key> returns {ok, scope, rev, items}.
 *        A missing scope file is represented by rev 0 and an empty item list.
 *   PUT  accepts a full replacement {rev, items} and requires a non-empty
 *        X-Dsbot-Todolist-Actor header. A stale revision returns 409; malformed
 *        bodies and items are rejected before entering the mutation queue.
 *        Successful responses wait for the current state to reach disk.
 *
 * Attribution is server-owned. Unchanged items retain their actor and
 * timestamps; edits preserve createdAt but take the request actor and a new
 * updatedAt. New items receive both timestamps from the server.
 *
 * Each scope owns scopes/<scopeKey>.json and an independent revision counter.
 * An omitted scope selects global. The legacy single todos.json is migrated
 * once to scopes/global.json with a timestamped backup.
 *
 * config.dataPath is the profile-derived todos.json path from cordis.patch.yml.
 * Filesystem work is lazy: invalid configuration is reported per request
 * rather than preventing the host profile from starting.
 *
 * @module dsbot-todolist
 */
import { ScopedStores, DEFAULT_SCOPE, SCOPE_RE, migrateLegacyFile, resolveDataPath, shapeItem } from './store.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-todolist'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** The single exact Fetch route this plugin exposes. */
export const ROUTES = Object.freeze(['/api/dsbot-todolist/todos'])

/** Methods served on that route (host answers others with 404). */
export const METHODS = Object.freeze(['GET', 'PUT'])

/** PUT requests must explicitly identify the actor; no default is substituted. */
export const ACTOR_HEADER = 'x-dsbot-todolist-actor'

/** IDs use the safe filename-segment grammar shared by scope identifiers. */
export const ITEM_ID_RE = /^[A-Za-z0-9_$.-]+$/
export const MAX_ID_LEN = 64

/**
 * Text is capped at 50 Unicode code points, matching client.clipText() and its
 * counter. UTF-16 length and the HTML maxlength attribute are not authoritative.
 */
export const MAX_TEXT = 50
export const countText = text => [...String(text)].length

/**
 * Bound request parsing and item processing before JSON.parse or validation.
 * These limits exceed legitimate payloads while bounding hostile CPU/memory use.
 */
export const MAX_BODY_BYTES = 64 * 1024
export const MAX_ITEMS = 200

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

const fail = (status, code, message) => json({ ok: false, error: { code, message } }, status)

/**
 * Return the trimmed actor header, or null when it is absent or blank. The
 * caller maps null to actor-required; no identity is inferred.
 */
export function validateActorValue(value) {
  if (typeof value !== 'string') return null
  const actor = value.trim()
  return actor === '' ? null : actor
}

/**
 * Scope resolution: absent query parameter = DEFAULT_SCOPE; present but
 * grammar-invalid (including empty) = null → caller answers 400
 * scope-invalid.
 */
export function resolveScope(request) {
  const raw = new URL(request.url).searchParams.get('scope')
  if (raw === null) return DEFAULT_SCOPE
  return SCOPE_RE.test(raw) ? raw : null
}

/**
 * Per-item contract validation. Returns {item} (normalized: trimmed text,
 * exactly the 8 contract fields) or {error} — caller maps error to 400
 * dsbot-todolist/item-invalid.
 */
export function validateItem(candidate) {
  const bad = message => ({ error: message })
  if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) return bad('item 必须是对象')
  const { id, text, done, order, actor, source, createdAt, updatedAt } = candidate
  if (typeof id !== 'string' || id.length < 1 || id.length > MAX_ID_LEN || !ITEM_ID_RE.test(id)) {
    return bad(`id 非法：需 1-${MAX_ID_LEN} 个 [A-Za-z0-9_$.-] 字符`)
  }
  const textLength = typeof text === 'string' ? countText(text.trim()) : -1
  if (typeof text !== 'string' || textLength < 1 || textLength > MAX_TEXT) {
    return bad(`text 非法：trim 后需 1-${MAX_TEXT} 个 Unicode 字符（码点）`)
  }
  if (typeof done !== 'boolean') return bad('done 非法：必须是布尔')
  if (typeof order !== 'number' || !Number.isFinite(order)) return bad('order 非法：必须是有限数字')
  for (const [label, value] of [['actor', actor], ['source', source], ['createdAt', createdAt], ['updatedAt', updatedAt]]) {
    if (typeof value !== 'string' || value.trim() === '') return bad(`${label} 非法：必须是非空字符串`)
  }
  return { item: shapeItem({ ...candidate, text: text.trim() }) }
}

/** GET → current in-memory state of `scope` (fresher than disk between flushes). */
const makeGet = (store, scope) => async () => json({ ok: true, scope, rev: store.rev, items: store.items })

/** PUT → full replacement of `scope` through that scope's serial queue. */
const makePut = (store, scope) => async request => {
  const actor = validateActorValue(request.headers.get(ACTOR_HEADER))
  if (actor === null) {
    return fail(400, 'dsbot-todolist/actor-required', `PUT 必须携带非空 ${ACTOR_HEADER} 头（身份必须显式声明）`)
  }
  let rawBody
  try { rawBody = await request.text() } catch {
    return fail(400, 'dsbot-todolist/body-invalid', 'PUT body 不可读')
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return fail(413, 'dsbot-todolist/body-too-large', `PUT body 超过 ${MAX_BODY_BYTES} 字节上限`)
  }
  let body
  try { body = JSON.parse(rawBody) } catch {
    return fail(400, 'dsbot-todolist/body-invalid', 'PUT body 必须是合法 JSON')
  }
  if (body === null || typeof body !== 'object' || typeof body.rev !== 'number' || !Array.isArray(body.items)) {
    return fail(400, 'dsbot-todolist/body-invalid', 'PUT body 必须是 {rev:number, items:array}')
  }
  if (body.items.length > MAX_ITEMS) {
    return fail(413, 'dsbot-todolist/too-many-items', `PUT items 超过 ${MAX_ITEMS} 条上限`)
  }
  const validated = []
  const seenIds = new Set()
  for (const candidate of body.items) {
    const v = validateItem(candidate)
    if (v.error) return fail(400, 'dsbot-todolist/item-invalid', v.error)
    if (seenIds.has(v.item.id)) {
      return fail(400, 'dsbot-todolist/duplicate-id', `PUT items 含重复 id：${v.item.id}（按 id 编辑/删除会同时命中多条）`)
    }
    seenIds.add(v.item.id)
    validated.push(v.item)
  }
  const result = await store.mutate((rev, items) => {
    if (body.rev !== rev) return null
    const now = new Date().toISOString()
    const prevById = new Map(items.map(item => [item.id, item]))
    const merged = []
    for (const item of validated) {
      const prev = prevById.get(item.id)
      if (prev === undefined) {
        merged.push(shapeItem({ ...item, actor, createdAt: now, updatedAt: now }))
      } else if (
        prev.text === item.text && prev.done === item.done &&
        prev.order === item.order && prev.source === item.source
      ) {
        merged.push(shapeItem(prev))
      } else {
        merged.push(shapeItem({ ...item, actor, createdAt: prev.createdAt, updatedAt: now }))
      }
    }
    return { rev: rev + 1, items: merged }
  })
  if (!result.applied) {
    return fail(409, 'dsbot-todolist/stale-rev', `客户端 rev ${body.rev} ≠ 服务端 rev ${result.rev}：请 GET 取最新基底后重放同一意图`)
  }
  await store.flushNow()
  return json({ ok: true, scope, rev: result.rev, items: result.items })
}

/**
 * Lazy store binding: config resolved + file loaded on first request. A bad
 * config answers dsbot-todolist/data-path-required on every request instead of
 * crashing the whole profile at boot (loud, never a fallback).
 */
const makeTodosHandler = config => {
  let storesPromise = null
  const ensureStores = () => {
    if (storesPromise === null) {
      storesPromise = (async () => {
        const dataPath = resolveDataPath(config)
        // One-time idempotent legacy migration before any scope store loads.
        await migrateLegacyFile(dataPath)
        return new ScopedStores(dataPath)
      })()
      storesPromise.catch(() => {}) // an unhandled rejection here would crash the process; handlers surface it per-request
    }
    return storesPromise
  }
  return async request => {
    let stores
    try {
      stores = await ensureStores()
    } catch (error) {
      return fail(500, 'dsbot-todolist/data-path-required', String(error?.message ?? error))
    }
    const scope = resolveScope(request)
    if (scope === null) {
      return fail(400, 'dsbot-todolist/scope-invalid', 'scope 参数非法：需 ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$（缺省 = global）')
    }
    let store
    try {
      store = await stores.ensure(scope)
    } catch (error) {
      return fail(500, 'dsbot-todolist/scope-error', String(error?.message ?? error))
    }
    try {
      if (request.method === 'GET') return await makeGet(store, scope)()
      if (request.method === 'PUT') return await makePut(store, scope)(request)
      return fail(404, 'dsbot-todolist/method-not-allowed', `仅支持 ${METHODS.join('/')}（宿主对未注册方法本就 404）`)
    } catch (error) {
      return fail(500, 'dsbot-todolist/todos-error', String(error?.message ?? error))
    }
  }
}

/** @param {import('@deepseek-ai/cordis').Context} ctx */
export function apply(ctx, config = {}) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/dsbot-todolist/todos',
    methods: [...METHODS],
    requestBody: 'buffered',
    fetch: makeTodosHandler(config),
  }), 'dsbot-todolist: /api/dsbot-todolist/todos route')
}
