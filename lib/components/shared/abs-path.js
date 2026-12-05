/**
 * Cross-host absolute-path predicate shared by the host-injected path guards.
 *
 * Host paths may live on macOS/Linux (POSIX `/`), Windows drive letters, or
 * Windows UNC shares, so "absolute" here means one of the three. Relative
 * paths and empty strings are never absolute. No trimming is performed: the
 * callers already guard against blank configuration and keep the raw value.
 *
 * @module dsbot-addons/shared/abs-path
 */

const DRIVE_RE = /^[A-Za-z]:[\\/]/
const UNC_RE = /^\\\\[^\\]+\\/

export function isAnyHostAbsolutePath(value) {
  if (typeof value !== 'string' || value === '') return false
  if (value.startsWith('/')) return true
  return DRIVE_RE.test(value) || UNC_RE.test(value)
}
