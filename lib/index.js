/**
 * Root host orchestrator for the single-package dsbot-addons plugin.
 *
 * The three components still own their route contracts and storage code under
 * lib/components/. This module mounts them on one Cordis plugin so a profile
 * installs dsbot-addons once instead of three separate packages:
 *
 *   /api/dsbot-sidebar-enhance/section-colors   GET|PUT
 *   /api/dsbot-sidebar-enhance/settings         GET|PUT
 *   /api/dsbot-group-tree/fork                  POST
 *   /api/dsbot-group-tree/merge                 POST
 *   /api/dsbot-group-tree/tree                  POST
 *   /api/dsbot-todolist/todos                   GET|PUT
 *   /api/dsbot-todolist/capture                 POST
 *   /api/dsbot-todolist/resume-mark             POST
 *   /api/dsbot-addons/components                GET|PUT
 *
 * Component configuration stays nested under sidebarEnhance, groupTree, and
 * todolist in cordis.patch.yml; each component resolves its own paths lazily,
 * so a missing path is reported per request rather than at activation time.
 * Every route is registered through ctx.connection.fetch.register (never a
 * bare webServer route), which keeps the host's admit() cookie gate and lets
 * Cordis remove the routes when the plugin unloads.
 *
 * @module dsbot-addons
 */

import * as groupTree from './components/group-tree/index.js'
import * as sidebarEnhance from './components/sidebar-enhance/index.js'
import * as todolist from './components/todolist/index.js'
import { COMPONENT_KEYS, METHODS as COMPONENTS_METHODS, makeComponentsHandler } from './components-store.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsbot-addons'

/** Cordis waits only for the connection service before apply(). */
export const inject = ['connection']

/** The components switch route owned by this package. */
export const COMPONENTS_ROUTE = '/api/dsbot-addons/components'

/** Every route the root plugin registers, in registration order. */
export const ROUTES = Object.freeze([
  ...sidebarEnhance.ROUTES,
  ...groupTree.ROUTES,
  ...todolist.ROUTES,
  COMPONENTS_ROUTE,
])

/** Re-export the component ids for callers that build the switch payload. */
export { COMPONENT_KEYS }

/** Treat a missing or malformed config section as an empty one; each
 * component reports its own missing paths when a request arrives. */
const section = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {object} [config]
 */
export function apply(ctx, config = {}) {
  const root = section(config)
  sidebarEnhance.apply(ctx, section(root.sidebarEnhance))
  groupTree.apply(ctx, section(root.groupTree))
  todolist.apply(ctx, section(root.todolist))

  ctx.effect(() => ctx.connection.fetch.register({
    path: COMPONENTS_ROUTE,
    methods: [...COMPONENTS_METHODS],
    requestBody: 'buffered',
    fetch: makeComponentsHandler(root),
  }), 'dsbot-addons: /api/dsbot-addons/components route')
}
