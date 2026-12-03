/**
 * Root shell of the dsbot-addons plugin package.
 *
 * The three host components are separate Cordis entries addressed through the
 * package subpath exports (`dsbot-addons/sidebar-enhance`,
 * `dsbot-addons/group-tree`, `dsbot-addons/todolist`). This module owns the
 * shell face:
 *
 *   GET|PUT /api/dsbot-addons/components
 *   GET     /api/dsbot-addons/components/events
 *
 * The GET response adds `hostActive`, a snapshot of which component subpath
 * entries are currently mounted in this process. The PUT contract is
 * unchanged: actor header, revision CAS, and atomic persistence live in
 * ./components-store.js.
 *
 * The events route is a zero-dependency Server-Sent Events stream. It sends a
 * full snapshot on connect and another whenever a component mounts/unmounts or
 * a PUT lands, so open browser tabs react without a page reload. Connections
 * rotate after MAX_LIFETIME_MS (leaving room for Desktop's update-lock request
 * drain) and EventSource reconnects by itself. Every connection keeps its
 * Request reachable so the abort signal keeps firing.
 *
 * Registering through ctx.connection.fetch.register keeps the host's admit()
 * cookie gate and lets Cordis remove the routes when the plugin unloads. The
 * component routes are owned by their own entries and are never registered
 * here, so a profile cannot end up with duplicate registrations.
 *
 * @module dsbot-addons
 */

import {
  COMPONENT_KEYS,
  COMPONENTS_EVENTS_ROUTE,
  METHODS as COMPONENTS_METHODS,
  makeComponentsHandler,
} from './components-store.js'
import { readHostActive, subscribeHostActive } from './host-registry.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-addons'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** The components switch route owned by this package. */
export const COMPONENTS_ROUTE = '/api/dsbot-addons/components'

/** The root shell registers the switch route and its SSE stream. */
export const ROUTES = Object.freeze([COMPONENTS_ROUTE, COMPONENTS_EVENTS_ROUTE])

/** Re-export the component ids for callers that build the switch payload. */
export { COMPONENT_KEYS }

/** Leave room for Desktop's 10-second update-lock request drain. */
const MAX_LIFETIME_MS = 6_000

/** Drop a client that stops reading instead of growing an unbounded queue. */
const MAX_QUEUED = 64

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

/**
 * Wrap the store handler so only a successful GET gains hostActive. PUT
 * responses and error envelopes keep the components-store contract verbatim.
 */
const makeRootHandler = components => async request => {
  const response = await components(request)
  if (request.method !== 'GET' || response.status !== 200) return response
  const body = await response.json()
  return json({ ...body, hostActive: readHostActive() })
}

/**
 * One SSE hub per plugin instance. It owns the open controllers, the host
 * liveness subscription, and the lifetime timers; nothing is shared across
 * plugin loads.
 */
const createEventsHub = getComponents => {
  const encoder = new TextEncoder()
  const clients = new Set()
  let chain = Promise.resolve()
  let closed = false

  /** Read the persisted switch state through the existing GET contract. */
  const readState = async () => {
    const components = getComponents()
    const response = await components(
      new Request('http://dsh.internal' + COMPONENTS_ROUTE, { method: 'GET' }))
    if (response.status !== 200) return { error: response }
    const body = await response.json()
    return { state: { rev: body.rev, components: body.components } }
  }

  const frame = state => `event: snapshot\ndata: ${JSON.stringify({
    rev: state.rev,
    components: state.components,
    hostActive: readHostActive(),
  })}\n\n`

  const leave = connection => {
    if (connection.closed) return
    connection.closed = true
    clients.delete(connection)
    clearTimeout(connection.timer)
    connection.timer = null
    try { connection.request.signal.removeEventListener('abort', connection.abort) } catch { /* already gone */ }
    try { connection.controller.close() } catch { /* already closed or errored */ }
  }

  const send = (connection, chunk) => {
    if (connection.closed) return
    if ((connection.controller.desiredSize ?? 0) < -MAX_QUEUED) {
      leave(connection)
      return
    }
    try { connection.controller.enqueue(chunk) } catch { leave(connection) }
  }

  const closeAll = () => {
    closed = true
    for (const connection of [...clients]) leave(connection)
  }

  /** Serialize broadcasts so frames reach every client in notification order. */
  const schedule = () => {
    if (closed) return
    chain = chain.then(async () => {
      if (closed || clients.size === 0) return
      const snapshot = await readState()
      if (snapshot.error) {
        closeAll()
        return
      }
      const chunk = encoder.encode(frame(snapshot.state))
      for (const connection of [...clients]) send(connection, chunk)
    }).catch(() => { /* schedule must never reject */ })
  }

  const handle = async request => {
    const snapshot = await readState()
    if (snapshot.error) return snapshot.error
    if (closed) {
      return json({ ok: false, error: { code: 'dsbot-addons/events-closed', message: 'SSE 通道已关闭' } }, 503)
    }
    let controller
    let connection = null
    const stream = new ReadableStream({
      start(own) { controller = own },
      cancel() { if (connection !== null) leave(connection) },
    })
    connection = {
      controller,
      request,
      abort: null,
      timer: null,
      closed: false,
    }
    connection.abort = () => leave(connection)
    clients.add(connection)
    send(connection, encoder.encode(frame(snapshot.state)))
    connection.timer = setTimeout(() => {
      send(connection, encoder.encode(': rotate\n\n'))
      leave(connection)
    }, MAX_LIFETIME_MS)
    connection.timer.unref?.()
    request.signal.addEventListener('abort', connection.abort, { once: true })
    if (request.signal.aborted) leave(connection)
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
      },
    })
  }

  return { handle, schedule, closeAll }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} [config]
 */
export function apply(ctx, config = {}) {
  let components = null
  const hub = createEventsHub(() => components)
  components = makeComponentsHandler(config ?? {}, { onChanged: () => hub.schedule() })

  ctx.effect(() => {
    const unsubscribe = subscribeHostActive(() => hub.schedule())
    const rootRoute = ctx.connection.fetch.register({
      path: COMPONENTS_ROUTE,
      methods: [...COMPONENTS_METHODS],
      requestBody: 'buffered',
      fetch: makeRootHandler(components),
    })
    const eventsRoute = ctx.connection.fetch.register({
      path: COMPONENTS_EVENTS_ROUTE,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: hub.handle,
    })
    return () => {
      unsubscribe()
      rootRoute()
      eventsRoute()
      hub.closeAll()
    }
  }, 'dsbot-addons: components routes and liveness stream')
}
