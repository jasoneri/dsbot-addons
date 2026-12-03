/**
 * Root shell of the dsbot-addons plugin package.
 *
 * The three host components are separate Cordis entries addressed through the
 * package subpath exports (`dsbot-addons/sidebar-enhance`,
 * `dsbot-addons/group-tree`, `dsbot-addons/todolist`). This module therefore
 * owns only the shell face:
 *
 *   GET|PUT /api/dsbot-addons/components
 *
 * The GET response adds `hostActive`, a snapshot of which component subpath
 * entries are currently mounted in this process. The PUT contract is
 * unchanged: actor header, revision CAS, and atomic persistence live in
 * ./components-store.js.
 *
 * Registering through ctx.connection.fetch.register keeps the host's admit()
 * cookie gate and lets Cordis remove the route when the plugin unloads. The
 * component routes are owned by their own entries and are never registered
 * here, so a profile cannot end up with duplicate registrations.
 *
 * @module dsbot-addons
 */

import { COMPONENT_KEYS, METHODS as COMPONENTS_METHODS, makeComponentsHandler } from './components-store.js'
import { readHostActive } from './host-registry.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-addons'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** The components switch route owned by this package. */
export const COMPONENTS_ROUTE = '/api/dsbot-addons/components'

/** The root shell registers only its own switch route. */
export const ROUTES = Object.freeze([COMPONENTS_ROUTE])

/** Re-export the component ids for callers that build the switch payload. */
export { COMPONENT_KEYS }

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

/**
 * Wrap the store handler so only a successful GET gains hostActive. PUT
 * responses and error envelopes keep the components-store contract verbatim.
 */
const makeRootHandler = config => {
  const components = makeComponentsHandler(config)
  return async request => {
    const response = await components(request)
    if (request.method !== 'GET' || response.status !== 200) return response
    const body = await response.json()
    return json({ ...body, hostActive: readHostActive() })
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} [config]
 */
export function apply(ctx, config = {}) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: COMPONENTS_ROUTE,
    methods: [...COMPONENTS_METHODS],
    requestBody: 'buffered',
    fetch: makeRootHandler(config ?? {}),
  }), 'dsbot-addons: /api/dsbot-addons/components route')
}
