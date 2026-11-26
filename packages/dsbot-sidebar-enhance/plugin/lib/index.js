/**
 * Host-side storage for synchronized sidebar section colors.
 *
 * The host section.color field accepts only its five named colors. This plugin
 * therefore owns a versioned JSON store for its extended palette; the browser
 * keeps a local cache and synchronizes it through one authenticated route.
 *
 *   GET /api/dsbot-sidebar-enhance/section-colors
 *     Returns {ok:true, rev, colors}; a missing file starts at revision zero.
 *   PUT /api/dsbot-sidebar-enhance/section-colors
 *     Requires a non-empty actor header and {op:"set"|"clear", id, hex?, rev}.
 *     A stale revision returns 409. Successful writes atomically replace the
 *     file before returning the incremented revision and complete color map.
 *
 * Registration through ctx.connection.fetch.register and ctx.effect preserves
 * the host's admit() cookie authentication and disposer lifecycle. A bare
 * webServer route would bypass that trust boundary and is not used.
 *
 * cordis.patch.yml derives dataPath from profileContext.home. Invalid or
 * missing configuration is reported per request rather than silently falling
 * back to another location. The filesystem is first touched by a request.
 *
 * @module dsbot-sidebar-enhance
 */

import { promises as fsp } from 'node:fs'
import path from 'node:path'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-sidebar-enhance'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** The single exact Fetch route this plugin exposes. */
export const ROUTES = Object.freeze(['/api/dsbot-sidebar-enhance/section-colors'])

/** Methods served on that route (host answers others with 404). */
export const METHODS = Object.freeze(['GET', 'PUT'])

/**
 * PUT requires an explicit, non-empty actor identity. The browser sends
 * "user", the only writer this plugin has.
 */
export const ACTOR_HEADER = 'x-dsbot-sidebar-enhance-actor'

/** Section ids share the group-tree safe-segment grammar, 1-64 chars. */
export const SECTION_ID_RE = /^[A-Za-z0-9_$.-]{1,64}$/

/** Stored colors are always lowercase 6-digit hex (client normalizes too;
 * PUT validates against the lowercased input, so "#F0E442" is accepted and
 * stored as "#f0e442"). */
export const HEX_RE = /^#[0-9a-f]{6}$/

/** Trust boundary: a hostile PUT must not burn unbounded CPU/memory. */
export const MAX_BODY_BYTES = 64 * 1024
export const MAX_COLORS = 64

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

const fail = (status, code, message) => json({ ok: false, error: { code, message } }, status)

/** Require a trimmed actor header; absent and blank values are rejected. */
export function validateActorValue(value) {
  if (typeof value !== 'string') return null
  const actor = value.trim()
  return actor === '' ? null : actor
}

/** dataPath is mandatory and must be an absolute profile-owned path. */
export function resolveDataPath(config) {
  const dataPath = config == null ? undefined : config.dataPath
  if (typeof dataPath !== 'string' || dataPath.trim() === '' || !path.isAbsolute(dataPath)) {
    throw new Error('dataPath 未注入：需要宿主 profileContext.home 派生的绝对路径（/data/dsbot-sidebar-enhance/section-colors.json）')
  }
  return dataPath
}

/**
 * Plugin-owned JSON store, single-process serial queue (the cordis service is
 * the only writer). Every mutation writes tmp file + rename for atomicity;
 * the in-memory state is only replaced after the rename succeeds.
 */
export class ColorStore {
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
        this.state = { rev: 0, colors: {} }
        return this.state
      }
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('colors 文件不是合法 JSON：' + this.dataPath)
    }
    const revRaw = parsed == null ? undefined : parsed.rev
    const rev = typeof revRaw === 'number' && Number.isFinite(revRaw) && revRaw >= 0 ? Math.floor(revRaw) : 0
    const src = parsed != null && parsed.colors != null && typeof parsed.colors === 'object' ? parsed.colors : {}
    const colors = {}
    for (const key of Object.keys(src)) {
      if (!SECTION_ID_RE.test(key)) continue
      const hex = src[key]
      if (typeof hex === 'string' && HEX_RE.test(hex)) colors[key] = hex
    }
    this.state = { rev, colors }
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

  /** Serialized CAS mutation: fn(rev, colorsClone) → {rev, colors} | null (null = stale rev). */
  mutate(fn) {
    const run = async () => {
      const cur = await this.load()
      const next = fn(cur.rev, { ...cur.colors })
      if (next === null) return { applied: false, rev: cur.rev, colors: cur.colors }
      const state = { rev: next.rev, colors: next.colors }
      await this.writeAtomic(state)
      this.state = state
      return { applied: true, rev: state.rev, colors: state.colors }
    }
    const p = this.chain.then(run, run)
    this.chain = p.then(() => {}, () => {})
    return p
  }
}

/** PUT: single-intent envelope + CAS + actor gate. */
async function handlePut(store, request) {
  // Validate the actor before reading the body. The identity is not persisted.
  const actor = validateActorValue(request.headers.get(ACTOR_HEADER))
  if (actor === null) {
    return fail(400, 'dsbot-sidebar-enhance/actor-required',
      `PUT 必须携带非空 ${ACTOR_HEADER} 头（身份必须显式声明，无默认值）`)
  }
  let raw
  try {
    raw = await request.text()
  } catch {
    return fail(400, 'dsbot-sidebar-enhance/body-invalid', 'PUT body 不可读')
  }
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return fail(413, 'dsbot-sidebar-enhance/body-too-large', `PUT body 超过 ${MAX_BODY_BYTES} 字节上限`)
  }
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    return fail(400, 'dsbot-sidebar-enhance/body-invalid', 'PUT body 必须是合法 JSON')
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return fail(400, 'dsbot-sidebar-enhance/body-invalid', 'PUT body 必须是 {op,id,hex?,rev} 对象')
  }
  const { op, id, hex, rev } = body
  if (op !== 'set' && op !== 'clear') {
    return fail(400, 'dsbot-sidebar-enhance/op-invalid', 'op 必须是 "set" 或 "clear"')
  }
  if (typeof id !== 'string' || !SECTION_ID_RE.test(id)) {
    return fail(400, 'dsbot-sidebar-enhance/id-invalid', 'id 非法：需 1-64 个 [A-Za-z0-9_$.-] 字符')
  }
  if (typeof rev !== 'number' || !Number.isFinite(rev) || rev < 0) {
    return fail(400, 'dsbot-sidebar-enhance/rev-invalid', 'rev 必须是非负数字')
  }
  let wantHex = ''
  if (op === 'set') {
    if (typeof hex !== 'string' || !HEX_RE.test(hex.toLowerCase())) {
      return fail(400, 'dsbot-sidebar-enhance/hex-invalid', 'hex 必须是 6 位 #rrggbb')
    }
    wantHex = hex.toLowerCase()
  }
  const cur = await store.load()
  if (op === 'set' && !Object.prototype.hasOwnProperty.call(cur.colors, id) &&
      Object.keys(cur.colors).length >= MAX_COLORS) {
    return fail(413, 'dsbot-sidebar-enhance/too-many-colors', `colors 超过 ${MAX_COLORS} 条上限`)
  }
  const result = await store.mutate((curRev, colors) => {
    if (rev !== curRev) return null
    if (op === 'set') colors[id] = wantHex
    else delete colors[id]
    return { rev: curRev + 1, colors }
  })
  if (!result.applied) {
    return fail(409, 'dsbot-sidebar-enhance/stale-rev',
      `客户端 rev ${rev} ≠ 服务端 rev ${result.rev}：请 GET 取最新基底后重放同一意图`)
  }
  return json({ ok: true, rev: result.rev, colors: result.colors })
}

const makeHandler = config => {
  /* Lazy boot: the constructor itself never throws (it only stores the path);
   * resolveDataPath's loud error surfaces here, on the first request, as 500
   * data-path-required. `catch(() => {})` keeps that first rejection from
   * becoming an unhandled rejection between requests; handlers re-await it
   * and surface it per-request. */
  let storePromise = null
  const ensureStore = () => {
    if (storePromise === null) {
      storePromise = (async () => new ColorStore(resolveDataPath(config)))()
      storePromise.catch(() => {})
    }
    return storePromise
  }
  return async request => {
    let store
    try {
      store = await ensureStore()
    } catch (error) {
      return fail(500, 'dsbot-sidebar-enhance/data-path-required', String(error?.message ?? error))
    }
    try {
      if (request.method === 'GET') {
        const state = await store.load()
        return json({ ok: true, rev: state.rev, colors: state.colors })
      }
      if (request.method === 'PUT') return await handlePut(store, request)
      return fail(404, 'dsbot-sidebar-enhance/method-not-allowed', `仅支持 ${METHODS.join('/')}（宿主对未注册方法本就 404）`)
    } catch (error) {
      return fail(500, 'dsbot-sidebar-enhance/colors-error', String(error?.message ?? error))
    }
  }
}

/** @param {import('@deepseek-ai/cordis').Context} ctx */
export function apply(ctx, config = {}) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/dsbot-sidebar-enhance/section-colors',
    methods: [...METHODS],
    requestBody: 'buffered',
    fetch: makeHandler(config),
  }), 'dsbot-sidebar-enhance: /api/dsbot-sidebar-enhance/section-colors route')
}
