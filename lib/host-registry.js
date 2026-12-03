/**
 * In-process liveness registry for the host component subpath entries.
 *
 * Each component is installed as its own Cordis entry (`dsbot-addons/
 * sidebar-enhance`, `dsbot-addons/group-tree`, `dsbot-addons/todolist`). The
 * root shell cannot inspect the DSH profile, so the components report their
 * own lifecycle here: `apply()` marks the key active and the effect disposer
 * removes it. The root components route reads a snapshot and returns it as
 * `hostActive`, and the events route subscribes to push the same snapshot to
 * open browser tabs.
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

/** Change listeners. Only inactive↔active transitions notify; mount-count
 * changes inside the active state do not. */
const listeners = new Set()

const assertKey = key => {
  if (!COMPONENT_KEYS.includes(key)) {
    throw new TypeError(`unknown host component key: ${String(key)}`)
  }
}

/** Notify every listener with a fresh dense snapshot. Listener errors are
 * isolated so one bad subscriber cannot break lifecycle calls or peers. */
const notifyHostActive = () => {
  if (listeners.size === 0) return
  const snapshot = readHostActive()
  for (const listener of [...listeners]) {
    try { listener(snapshot) } catch { /* listeners are isolated */ }
  }
}

/**
 * Mark one component active and return its disposer. The disposer is
 * idempotent and only removes the component once every mount has disposed.
 * Only the first mount (0→1) and the last dispose (1→0) notify.
 */
export function markHostActive(key) {
  assertKey(key)
  const wasActive = active.has(key)
  active.set(key, (active.get(key) ?? 0) + 1)
  if (!wasActive) notifyHostActive()
  let released = false
  return () => {
    if (released) return
    released = true
    const had = active.has(key)
    const count = (active.get(key) ?? 0) - 1
    if (count > 0) active.set(key, count)
    else if (had) {
      active.delete(key)
      notifyHostActive()
    }
  }
}

/** Remove a component regardless of its mount count. Notifies only when the
 * key actually existed; an absent key is a no-op. */
export function clearHostActive(key) {
  assertKey(key)
  if (active.delete(key)) notifyHostActive()
}

/** Readable snapshot with every known component key present as a boolean. */
export function readHostActive() {
  const snapshot = {}
  for (const key of COMPONENT_KEYS) snapshot[key] = active.has(key)
  return snapshot
}

/**
 * Subscribe to inactive↔active transitions. The listener receives a dense
 * hostActive snapshot. Returns an idempotent unsubscribe function.
 */
export function subscribeHostActive(listener) {
  if (typeof listener !== 'function') {
    throw new TypeError('subscribeHostActive requires a function')
  }
  listeners.add(listener)
  let subscribed = true
  return () => {
    if (!subscribed) return
    subscribed = false
    listeners.delete(listener)
  }
}
