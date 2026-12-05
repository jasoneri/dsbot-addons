/**
 * Cross-host absolute-path guards for host-injected configuration.
 *
 * The host may inject paths from macOS/Linux, Windows drive letters, or
 * Windows UNC shares. The shared predicate must accept all three shapes and
 * keep relative paths, blank values and non-strings non-absolute, while every
 * call site keeps its original error type and message.
 *
 * @module dsbot-addons/shared/abs-path
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { isAnyHostAbsolutePath } from '../lib/components/shared/abs-path.js'
import { assertDbPath, DbPathError } from '../lib/components/group-tree/db.js'
import { resolveDbPath } from '../lib/components/todolist/db.js'

test('abs-path: accepts POSIX absolute paths', () => {
  assert.equal(isAnyHostAbsolutePath('/Users/x/Project'), true)
  assert.equal(isAnyHostAbsolutePath('/'), true)
  assert.equal(isAnyHostAbsolutePath('/data/dsbot-todolist/todos.sqlite'), true)
})

test('abs-path: accepts Windows drive letters with either separator', () => {
  assert.equal(isAnyHostAbsolutePath('P:\\a\\b'), true)
  assert.equal(isAnyHostAbsolutePath('P:/a/b'), true)
  assert.equal(isAnyHostAbsolutePath('C:\\data\\todos.sqlite'), true)
  assert.equal(isAnyHostAbsolutePath('z:/lower/drive'), true)
})

test('abs-path: accepts Windows UNC shares', () => {
  assert.equal(isAnyHostAbsolutePath('\\\\host\\share'), true)
  assert.equal(isAnyHostAbsolutePath('\\\\nas-1\\data\\todos.sqlite'), true)
})

test('abs-path: keeps relative paths, blank values and non-strings non-absolute', () => {
  assert.equal(isAnyHostAbsolutePath('a/b'), false)
  assert.equal(isAnyHostAbsolutePath('./a/b'), false)
  assert.equal(isAnyHostAbsolutePath('C:name'), false)
  assert.equal(isAnyHostAbsolutePath(''), false)
  assert.equal(isAnyHostAbsolutePath('   '), false)
  assert.equal(isAnyHostAbsolutePath(undefined), false)
  assert.equal(isAnyHostAbsolutePath(null), false)
  assert.equal(isAnyHostAbsolutePath(123), false)
})

test('abs-path: group-tree assertDbPath accepts drive and UNC paths', () => {
  assert.equal(assertDbPath('P:\\a\\group-tree.sqlite'), 'P:\\a\\group-tree.sqlite')
  assert.equal(assertDbPath('\\\\host\\share\\group-tree.sqlite'), '\\\\host\\share\\group-tree.sqlite')
})

test('abs-path: group-tree assertDbPath still rejects relative and blank paths', () => {
  assert.throws(() => assertDbPath('a/b'), DbPathError)
  assert.throws(() => assertDbPath('  '), DbPathError)
  assert.throws(() => assertDbPath(undefined), DbPathError)
})

test('abs-path: todolist resolveDbPath accepts an explicit drive-letter dbPath', () => {
  const resolved = resolveDbPath({ dbPath: 'P:/data/dsbot-todolist/todos.sqlite' })
  assert.equal(resolved, 'P:/data/dsbot-todolist/todos.sqlite')
})

test('abs-path: todolist resolveDbPath still rejects a relative explicit dbPath', () => {
  assert.throws(() => resolveDbPath({ dbPath: 'relative/todos.sqlite' }), /必须是绝对路径/)
})
