/**
 * Host routes and persistence boundary for session-scoped todo lists.
 *
 * Routes are registered through ctx.connection.fetch.register(...), so the
 * connection service owns authentication and Cordis removes them on unload.
 * The browser and server use revision-based compare-and-swap (CAS) writes.
 *
 *   GET  /api/dsbot-todolist/todos?scope=<key>[&withContext=1]
 *        returns {ok, scope, rev, items}. `items[]` keeps exactly its eight
 *        contract fields; withContext adds a top-level `contexts` map.
 *   PUT  /api/dsbot-todolist/todos?scope=<key>
 *        accepts a full replacement {rev, items} and requires a non-empty
 *        X-Dsbot-Todolist-Actor header. A stale revision returns 409.
 *   POST /api/dsbot-todolist/capture?scope=<key>
 *        reads the room, distills at most one todo with its snapshot, and
 *        reports {status: added | no-progress | skipped | rejected}.
 *   POST /api/dsbot-todolist/resume-mark?scope=<key>
 *        records {id, requestId} and increments resumeCount. It never touches
 *        item text, done, or the revision.
 *
 * Attribution is server-owned. Unchanged items retain their actor and
 * timestamps; edits preserve createdAt but take the request actor and a new
 * updatedAt. New items receive both timestamps from the server.
 *
 * Storage is a single SQLite file beside the configured dataPath. Existing
 * scopes/*.json files are imported once, in one transaction, and archived.
 *
 * @module dsbot-todolist
 */
import {
  DEFAULT_SCOPE,
  ITEM_ID_RE,
  MAX_BODY_BYTES,
  MAX_ID_LEN,
  MAX_ITEMS,
  MAX_TEXT,
  SCOPE_RE,
  countText,
  shapeItem,
} from './limits.js'
import { ScopedStores, markResumed } from './store.js'
import { captureWithLock, runCapture } from './capture.js'
import { markHostActive } from '../../host-registry.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-todolist'

/** Liveness key shared with the root shell and the browser switches. */
const HOST_KEY = 'todolist'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** Every route this plugin exposes, in registration order. */
export const ROUTES = Object.freeze([
  '/api/dsbot-todolist/todos',
  '/api/dsbot-todolist/capture',
  '/api/dsbot-todolist/resume-mark',
])

/** Methods served on the todos route (the host answers others with 404). */
export const METHODS = Object.freeze(['GET', 'PUT'])

/** The capture and resume routes answer POST only. */
export const POST_METHODS = Object.freeze(['POST'])

/** PUT requests must explicitly identify the actor; no default is substituted. */
export const ACTOR_HEADER = 'x-dsbot-todolist-actor'

export { DEFAULT_SCOPE, ITEM_ID_RE, MAX_ID_LEN, MAX_TEXT, SCOPE_RE, countText, shapeItem }

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

const fail = (status, code, message) => json({ ok: false, error: { code, message } }, status)

const SCOPE_INVALID = 'scope 参数非法：需 ^[A-Za-z0-9][A-Za-z0-9_$.-]{0,63}$（缺省 = global）'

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

/** Read a JSON body with the size ceiling applied before parsing. */
async function readJsonBody(request) {
  let rawBody
  try { rawBody = await request.text() } catch {
    return { error: fail(400, 'dsbot-todolist/body-invalid', 'body 不可读') }
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return { error: fail(413, 'dsbot-todolist/body-too-large', `body 超过 ${MAX_BODY_BYTES} 字节上限`) }
  }
  if (rawBody.trim() === '') return { value: {} }
  try {
    return { value: JSON.parse(rawBody) }
  } catch {
    return { error: fail(400, 'dsbot-todolist/body-invalid', 'body 必须是合法 JSON') }
  }
}

/** GET → current state of `scope` (optionally with its snapshots). */
const makeGet = (database, scope, withContext) => async () => {
  const state = database.read(scope)
  const body = { ok: true, scope, rev: state.rev, items: state.items }
  if (withContext) body.contexts = database.contexts(scope)
  return json(body)
}

/** PUT → full replacement of `scope` through the CAS transaction. */
const makePut = (database, scope) => async request => {
  const actor = validateActorValue(request.headers.get(ACTOR_HEADER))
  if (actor === null) {
    return fail(400, 'dsbot-todolist/actor-required', `PUT 必须携带非空 ${ACTOR_HEADER} 头（身份必须显式声明）`)
  }
  const parsed = await readJsonBody(request)
  if (parsed.error) return parsed.error
  const body = parsed.value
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
  const now = new Date().toISOString()
  const result = await database.mutate(scope, (rev, items) => {
    if (body.rev !== rev) return null
    const prevById = new Map(items.map(item => [item.id, item]))
    const merged = []
    let changed = validated.length !== items.length
    for (const item of validated) {
      const prev = prevById.get(item.id)
      if (prev === undefined) {
        changed = true
        merged.push(shapeItem({ ...item, actor, createdAt: now, updatedAt: now }))
      } else if (
        prev.text === item.text && prev.done === item.done &&
        prev.order === item.order && prev.source === item.source
      ) {
        merged.push(shapeItem(prev))
      } else {
        changed = true
        merged.push(shapeItem({ ...item, actor, createdAt: prev.createdAt, updatedAt: now }))
      }
    }
    if (!changed) return { unchanged: true, rev, items: merged }
    return { rev: rev + 1, items: merged }
  }, now)
  if (!result.applied) {
    return fail(409, 'dsbot-todolist/stale-rev', `客户端 rev ${body.rev} ≠ 服务端 rev ${result.rev}：请 GET 取最新基底后重放同一意图`)
  }
  return json({ ok: true, scope, rev: result.rev, items: result.items })
}

/**
 * Lazy binding shared by every route: the config is resolved and the database
 * opened on first request, never at apply() time. A bad config answers
 * data-path-required per request instead of crashing the profile at boot.
 */
const makeBinding = (ctx, config) => {
  const stores = new ScopedStores(config)
  const ensure = () => stores.ensure()
  return {
    stores,
    ensure,
    bot: () => buildBotChannel(ctx),
    llm: () => (typeof ctx.get === 'function' ? ctx.get('llm') : ctx.llm),
  }
}

/** POST /capture → one click, at most one todo. */
const makeCapture = (binding, config, scope, database) => async request => {
  const parsed = await readJsonBody(request)
  if (parsed.error) return parsed.error
  const body = parsed.value ?? {}
  const actor = validateActorValue(request.headers.get(ACTOR_HEADER)) ?? 'user'
  let llm = null
  try { llm = binding.llm() } catch { llm = null }
  try {
    const result = await captureWithLock(scope, () => runCapture({
      bot: binding.bot(),
      llm,
      database,
      scope,
      actor,
      summaryModel: config?.summaryModel ?? null,
      rescan: body.rescan === true,
    }))
    const state = database.read(scope)
    return json({
      ok: true,
      status: result.status,
      scope,
      rev: result.rev ?? state.rev,
      items: result.items ?? state.items,
      contexts: database.contexts(scope),
      ...(result.addedItem ? { addedItem: result.addedItem, context: result.context } : {}),
      ...(result.reason ? { reason: result.reason } : {}),
      ...(result.diagnostics ? { diagnostics: result.diagnostics } : {}),
    })
  } catch (error) {
    if (error?.name === 'AbortError') return fail(499, 'dsbot-todolist/capture-aborted', '记入待办已取消')
    return fail(500, 'dsbot-todolist/capture-error', String(error?.message ?? error))
  }
}

/** POST /resume-mark → record one resume hand-off. */
const makeResumeMark = (binding, scope, database) => async request => {
  const parsed = await readJsonBody(request)
  if (parsed.error) return parsed.error
  const body = parsed.value ?? {}
  if (typeof body.id !== 'string' || !ITEM_ID_RE.test(body.id)) {
    return fail(400, 'dsbot-todolist/item-invalid', 'resume-mark 需要合法的 id')
  }
  const requestId = typeof body.requestId === 'string' ? body.requestId : null
  const result = markResumed(database.db, scope, { id: body.id, requestId }, new Date().toISOString())
  if (!result.found) return fail(404, 'dsbot-todolist/item-missing', `scope ${scope} 中不存在待办 ${body.id}`)
  return json({ ok: true, scope, id: body.id, meta: result.meta })
}

/** Shared route wrapper: scope resolution, lazy binding and error mapping. */
const route = (binding, handlerFor) => async request => {
  const scope = resolveScope(request)
  if (scope === null) return fail(400, 'dsbot-todolist/scope-invalid', SCOPE_INVALID)
  try {
    const database = await binding.ensure()
    return await handlerFor(scope, database)(request)
  } catch (error) {
    return fail(500, 'dsbot-todolist/route-error', String(error?.message ?? error))
  }
}

const makeTodosHandler = (binding) => {
  return route(binding, (scope, database) => async request => {
    const withContext = new URL(request.url).searchParams.get('withContext') === '1'
    if (request.method === 'GET') return makeGet(database, scope, withContext)()
    if (request.method === 'PUT') return makePut(database, scope)(request)
    return fail(404, 'dsbot-todolist/method-not-allowed', `仅支持 ${METHODS.join('/')}（宿主对未注册方法本就 404）`)
  })
}

/**
 * In-process bot channel: fixed endpoint names selected by this module, never
 * supplied by a caller. Mirrors the group-tree implementation so both plugins
 * use one authenticated owner-peer pattern.
 */
export function buildBotChannel(ctx) {
  return {
    async call(endpoint, payload = {}) {
      const peer = ctx.connection.createPeer({ principal: { kind: 'owner' } })
      try {
        const handler = ctx.connection.createSharedFetchHandler('/api')
        const url = new URL('http://dsh.internal/api/bot')
        handler.requestBodyMode({ method: 'POST', url })
        const request = new Request('http://dsh.internal/api/bot', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint, payload }),
        })
        const res = await handler.fetch(request, peer)
        const envelope = await res.json().catch(() => ({}))
        if (res.status !== 200 || envelope?.ok !== true) {
          throw new Error(`/api/bot ${endpoint} 失败：${envelope?.error?.message ?? `HTTP ${res.status}`}`)
        }
        return envelope.value
      } finally {
        await peer.dispose()
      }
    },
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx, config = {}) {
  // One binding for all three routes: a single database and capture lock map.
  const binding = makeBinding(ctx, config)

  ctx.effect(() => markHostActive(HOST_KEY), 'dsbot-todolist: host-active flag')

  ctx.effect(() => () => binding.stores.close(), 'dsbot-todolist: sqlite lifetime')

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTES[0],
    methods: [...METHODS],
    requestBody: 'buffered',
    fetch: makeTodosHandler(binding),
  }), 'dsbot-todolist: /api/dsbot-todolist/todos route')

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTES[1],
    methods: [...POST_METHODS],
    requestBody: 'buffered',
    fetch: route(binding, (scope, database) => makeCapture(binding, config, scope, database)),
  }), 'dsbot-todolist: /api/dsbot-todolist/capture route')

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTES[2],
    methods: [...POST_METHODS],
    requestBody: 'buffered',
    fetch: route(binding, (scope, database) => makeResumeMark(binding, scope, database)),
  }), 'dsbot-todolist: /api/dsbot-todolist/resume-mark route')
}
