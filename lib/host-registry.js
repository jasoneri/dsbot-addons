/**
 * In-process liveness registry for the host component subpath entries.
 *
 * Each component is installed as its own Cordis entry (`dsbot-addons/
 * sidebar-enhance`, `dsbot-addons/group-tree`, `dsbot-addons/todolist`). The
 * root shell cannot inspect the DSH profile, so the components report their
 * own lifecycle here: `apply()` marks the key active and the effect disposer
 * removes it. The root components route reads a snapshot and returns it as
 * `hostActive`, letting the browser avoid mounting a component whose host
 * half is not loaded.
 *
 * The registry is process-local and module-cached. It carries no data and is
 * never persisted; a fresh process starts with every component inactive.
 * Keys are the same three ids used by the browser switches: sidebarEnhance,
 * groupTree, and todolist.
 */

import { COMPONENT_KEYS } from './components-store.js'

/** Active mount counts; a count above one means apply ran twice without a
 * matching dispose (for example a test that never cleans up). */
const active = new Map()

const assertKey = key => {
  if (!COMPONENT_KEYS.includes(key)) {
    throw new TypeError(`unknown host component key: ${String(key)}`)
  }
}

/**
 * Mark one component active and return its disposer. The disposer is
 * idempotent and only removes the component once every mount has disposed.
 */
export function markHostActive(key) {
  assertKey(key)
  active.set(key, (active.get(key) ?? 0) + 1)
  let released = false
  return () => {
    if (released) return
    released = true
    const count = (active.get(key) ?? 0) - 1
    if (count > 0) active.set(key, count)
    else active.delete(key)
  }
}

/** Remove a component regardless of its mount count. Used by tests and by
 * explicit profile resets; ordinary lifecycle code uses the disposer. */
export function clearHostActive(key) {
  assertKey(key)
  active.delete(key)
}

/** Readable snapshot with every known component key present as a boolean. */
export function readHostActive() {
  const snapshot = {}
  for (const key of COMPONENT_KEYS) snapshot[key] = active.has(key)
  return snapshot
}
