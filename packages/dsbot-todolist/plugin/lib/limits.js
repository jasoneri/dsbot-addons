/**
 * Shared contract constants for the todo host: scope and item grammar, the
 * 50-codepoint text cap and the request-size bounds.
 *
 * These values are the public contract between the browser client, the host
 * routes and the capture pipeline. They live in one module so a change cannot
 * drift between the three.
 *
 * @module dsbot-todolist/limits
 */

/** Clients without an explicit scope share the global store. */
export const DEFAULT_SCOPE = 'global'

/**
 * Scope keys become file and column values: alnum start, then
 * [A-Za-z0-9_$.-], at most 64 characters. Path traversal is impossible by
 * grammar, not by filtering.
 */
export const SCOPE_RE = /^[A-Za-z0-9][A-Za-z0-9_$.-]{0,63}$/

export const isValidScopeKey = scope => typeof scope === 'string' && SCOPE_RE.test(scope)

/** IDs use the same safe segment grammar as scopes. */
export const ITEM_ID_RE = /^[A-Za-z0-9_$.-]+$/
export const MAX_ID_LEN = 64

/**
 * Text is capped at 50 Unicode code points, matching the client clipText() and
 * its counter. UTF-16 length and the HTML maxlength attribute are not
 * authoritative.
 */
export const MAX_TEXT = 50
export const countText = text => [...String(text ?? '')].length

/** Bound request parsing before JSON.parse or validation. */
export const MAX_BODY_BYTES = 64 * 1024
export const MAX_ITEMS = 200

/** Exactly the eight per-item fields the public API allows. */
export const ITEM_FIELDS = Object.freeze(['id', 'text', 'done', 'order', 'actor', 'source', 'createdAt', 'updatedAt'])

/** Object with exactly the contract's per-item keys, in contract order. */
export function shapeItem(item) {
  const shaped = {}
  for (const key of ITEM_FIELDS) shaped[key] = item[key]
  return shaped
}

/**
 * Validate the structural shape of a persisted item. Malformed data is a loud
 * error; the request boundary applies the stricter lexical checks.
 * @returns {string|null} Chinese reason on failure, null when structurally ok.
 */
export function validateItemShape(item) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return 'item 必须是对象'
  if (typeof item.id !== 'string' || item.id.length < 1 || item.id.length > MAX_ID_LEN) return 'id 非法'
  if (typeof item.text !== 'string' || item.text.length < 1) return 'text 非法'
  if (typeof item.done !== 'boolean') return 'done 非法'
  if (typeof item.order !== 'number' || !Number.isFinite(item.order)) return 'order 非法'
  for (const key of ['actor', 'source', 'createdAt', 'updatedAt']) {
    if (typeof item[key] !== 'string' || item[key].trim() === '') return `${key} 非法`
  }
  return null
}
