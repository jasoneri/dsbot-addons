/**
 * Authenticated host routes for group forking, merging, and lineage queries.
 *
 * ctx.connection.fetch.register routes through the host's connection.admit
 * request gate. Wrapping each registration in ctx.effect ensures that unloading
 * the plugin also unregisters its routes.
 *
 * Lineage is stored only in the configured SQLite database. Room notices and
 * memory files are not sources of parent/child relationships. The database is
 * opened lazily so plugin activation does not touch the filesystem.
 */
import { botChannel, ForkError, performFork } from './fork.js'
import { MergeError, performMerge } from './merge.js'
import { buildTree, DbPathError, assertDbPath, LineageError } from './db.js'
import { isAnyHostAbsolutePath } from '../shared/abs-path.js'
import { markHostActive } from '../../host-registry.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-group-tree'

/** Liveness key shared with the root shell and the browser switches. */
const HOST_KEY = 'groupTree'

/** Cordis waits for the connection service before apply(). */
export const inject = ['connection']

/** The three semantic operations exposed by this plugin. */
export const VERBS = Object.freeze(['fork', 'merge', 'tree'])

/** Exact authenticated routes registered by apply(). */
export const ROUTES = Object.freeze([
  '/api/dsbot-group-tree/fork',
  '/api/dsbot-group-tree/merge',
  '/api/dsbot-group-tree/tree',
])

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

/**
 * Require host-injected absolute paths. Missing configuration is an error;
 * never fall back to a process home directory or a relative path.
 */
const resolveMemoryRoot = (ctx, config) => {
  const root = config == null ? undefined : config.memoryRoot
  if (typeof root !== 'string' || root.trim() === '' || !isAnyHostAbsolutePath(root)) {
    throw new Error('memoryRoot 未注入：需要宿主 profileContext.home 派生的绝对路径')
  }
  return root
}

const resolveDbPath = (ctx, config) => {
  return assertDbPath(config == null ? undefined : config.dbPath)
}

const forkHandler = (ctx, config) => async request => {
  let body = {}
  try { body = await request.json() } catch { body = {} }
  // Inspect is a read-only dialog preflight and never touches SQLite.
  const inspect = body?.mode === 'inspect'
  let paths
  try {
    const memoryRoot = resolveMemoryRoot(ctx, config)
    paths = { memoryRoot, dbPath: inspect ? null : resolveDbPath(ctx, config) }
  } catch (error) {
    const message = String(error?.message ?? error)
    if (error instanceof DbPathError) return dbPathError('fork')(message)
    return memoryRootError('fork')(message)
  }
  try {
    return json(await performFork(botChannel(ctx), body, { ...paths, llm: resolveLlm(ctx) }))
  } catch (error) {
    const message = String(error?.message ?? error)
    return json({
      ok: false,
      verb: 'fork',
      implemented: true,
      message,
      error: {
        code: error instanceof ForkError
          ? error.code
          : error instanceof LineageError
            ? error.code
            : 'dsbot-group-tree/fork-error',
        message,
        details: {},
      },
    })
  }
}

const mergeHandler = (ctx, config) => async request => {
  let body = {}
  try { body = await request.json() } catch { body = {} }
  let paths
  try {
    paths = resolveHostPaths(ctx, config)
  } catch (error) {
    const message = String(error?.message ?? error)
    if (error instanceof DbPathError) return dbPathError('merge')(message)
    return memoryRootError('merge')(message)
  }
  try {
    const names = await loadRoomNames(ctx)
    return json(await performMerge(botChannel(ctx), body, { ...paths, names, llm: resolveLlm(ctx) }))
  } catch (error) {
    const message = String(error?.message ?? error)
    return json({
      ok: false,
      verb: 'merge',
      implemented: true,
      message,
      error: {
        code: error instanceof MergeError
          ? error.code
          : error instanceof LineageError
            ? error.code
            : 'dsbot-group-tree/merge-error',
        message,
        details: {},
      },
    })
  }
}

const treeHandler = (ctx, config) => async request => {
  let body = {}
  try { body = await request.json() } catch { body = {} }
  const roomId = typeof body.roomId === 'string' && ROOM_ID_RE.test(body.roomId)
    ? body.roomId
    : ''
  if (!roomId) {
    const message = `非法 roomId：${JSON.stringify(body.roomId)}`
    return json({
      ok: false,
      verb: 'tree',
      implemented: true,
      message,
      error: { code: 'dsbot-group-tree/tree-preflight', message, details: {} },
    })
  }
  let dbPath
  try {
    dbPath = resolveDbPath(ctx, config)
  } catch (error) {
    return dbPathError('tree')(String(error?.message ?? error))
  }
  try {
    const names = await loadRoomNames(ctx)
    return json(await buildTree(dbPath, roomId, { names }))
  } catch (error) {
    const message = String(error?.message ?? error)
    return json({
      ok: false,
      verb: 'tree',
      implemented: true,
      message,
      error: {
        code: error instanceof LineageError ? error.code : 'dsbot-group-tree/tree-error',
        message,
        details: {},
      },
    })
  }
}

/** Direct operation-to-handler mapping; no placeholder or forwarding routes. */
const HANDLERS = Object.freeze({
  fork: forkHandler,
  merge: mergeHandler,
  tree: treeHandler,
})

/** Room ids use the same safe path-segment grammar as ds-bot state. */
const ROOM_ID_RE = /^[A-Za-z0-9_$.-]+$/

const memoryRootError = verb => message => json({
  ok: false,
  verb,
  implemented: true,
  message,
  error: { code: 'dsbot-group-tree/memory-root-required', message, details: {} },
})

const dbPathError = verb => message => json({
  ok: false,
  verb,
  implemented: true,
  message,
  error: { code: 'dsbot-group-tree/db-path-required', message, details: {} },
})

const resolveHostPaths = (ctx, config) => {
  const memoryRoot = resolveMemoryRoot(ctx, config)
  const dbPath = resolveDbPath(ctx, config)
  return { memoryRoot, dbPath }
}

/** The host model service is optional; drafts degrade when it is absent. */
const resolveLlm = ctx => {
  try {
    if (typeof ctx?.get === 'function') return ctx.get('llm') ?? null
    return ctx?.llm ?? null
  } catch {
    return null
  }
}

/** Display names are optional decoration; room ids remain authoritative. */
const loadRoomNames = async ctx => {
  const names = new Map()
  try {
    const state = await botChannel(ctx).call('state', {})
    const rooms = Array.isArray(state?.rooms) ? state.rooms : []
    for (const room of rooms) {
      if (typeof room?.id === 'string' && typeof room?.name === 'string' && room.name.trim()) {
        names.set(room.id, room.name)
      }
    }
  } catch { /* Fall back to ids when the native state channel is unavailable. */ }
  return names
}

/**
 * Business failures retain HTTP 200 and stable error codes in the JSON envelope.
 * Request preflight happens before any room creation or memory writes.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx, config = {}) {
  for (const verb of VERBS) {
    const fetch = HANDLERS[verb](ctx, config)
    ctx.effect(() => {
      const dispose = ctx.connection.fetch.register({
        path: `/api/dsbot-group-tree/${verb}`,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch,
      })
      // One mark per plugin mount, owned by the first route's effect so the
      // three-effect registration order stays unchanged.
      const clearHostActive = verb === VERBS[0] ? markHostActive(HOST_KEY) : null
      return () => {
        dispose()
        if (clearHostActive !== null) clearHostActive()
      }
    }, `dsbot-group-tree: /${verb} route`)
  }
}
