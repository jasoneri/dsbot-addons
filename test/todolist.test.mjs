import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  ACTOR_HEADER,
  apply,
  countText,
  MAX_TEXT,
  name,
  resolveScope,
  ROUTES,
  validateItem,
} from '../packages/dsbot-todolist/plugin/lib/index.js'
import {
  DEFAULT_SCOPE,
  loadJson,
  migrateLegacyFile,
  ScopedStores,
} from '../packages/dsbot-todolist/plugin/lib/store.js'

const manifest = JSON.parse(await readFile(
  new URL('../packages/dsbot-todolist/plugin/package.json', import.meta.url), 'utf8',
))

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-todolist-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

function todo(id = 'todo-1', text = 'Write tests') {
  return {
    id,
    text,
    done: false,
    order: 0,
    actor: 'user',
    source: 'manual',
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
  }
}

function registerTodos(config) {
  const registrations = []
  const labels = []
  apply({
    effect(effect, label) { labels.push(label); return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }, config)
  assert.equal(registrations.length, 1)
  assert.deepEqual(registrations[0].methods, ['GET', 'PUT'])
  assert.equal(registrations[0].path, ROUTES[0])
  assert.equal(labels.length, 1)
  return registrations[0].fetch
}

function request(method, scope, body) {
  const url = new URL('http://dsbot.test/api/dsbot-todolist/todos')
  if (scope !== undefined) url.searchParams.set('scope', scope)
  return new Request(url, {
    method,
    ...(body === undefined ? {} : {
      headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
      body: JSON.stringify(body),
    }),
  })
}

test('todolist manifest uses the unified dsbot-todolist package identity', () => {
  assert.equal(manifest.name, 'dsbot-todolist')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.license, 'Apache-2.0')
  assert.equal(name, 'dsbot-todolist')
  assert.deepEqual(ROUTES, ['/api/dsbot-todolist/todos'])
})

test('todolist ScopedStores isolate scope state and reuse each loaded store', async t => {
  const directory = await temporaryDirectory(t)
  const stores = new ScopedStores(join(directory, 'todos.json'))
  const [first, sameFirst, second] = await Promise.all([
    stores.ensure('session-one'), stores.ensure('session-one'), stores.ensure('session-two'),
  ])
  assert.equal(first, sameFirst)
  assert.notEqual(first, second)
  assert.equal(stores.peek('session-one'), first)
  assert.equal(stores.peek('unknown'), null)
  await first.mutate(rev => ({ rev: rev + 1, items: [todo('one', 'First scope')] }))
  await second.mutate(rev => ({ rev: rev + 1, items: [todo('two', 'Second scope'), todo('three', 'Second again')] }))
  await Promise.all([first.flushNow(), second.flushNow()])
  assert.equal(first.rev, 1)
  assert.equal(first.items.length, 1)
  assert.equal(second.rev, 1)
  assert.equal(second.items.length, 2)
  assert.deepEqual((await loadJson(join(directory, 'scopes', 'session-one.json'))).items.map(item => item.text), ['First scope'])
  assert.equal((await loadJson(join(directory, 'scopes', 'session-two.json'))).items.length, 2)
  await assert.rejects(stores.ensure('../outside'), /scope/)
})

test('todolist Store CAS serializes writes and rejects stale revisions', async t => {
  const directory = await temporaryDirectory(t)
  const stores = new ScopedStores(join(directory, 'todos.json'))
  const store = await stores.ensure('cas')
  await store.load()
  const first = await store.mutate((rev, items) => rev === 0 && items.length === 0
    ? { rev: rev + 1, items: [todo()] }
    : null)
  assert.equal(first.applied, true)
  const stale = await store.mutate(() => null)
  assert.equal(stale.applied, false)
  assert.equal(stale.rev, 1)
  assert.equal(store.rev, 1)
  const second = await store.mutate(rev => ({ rev: rev + 1, items: [...store.items, todo('todo-2')] }))
  assert.equal(second.rev, 2)
  await store.flushNow()
  const disk = await loadJson(join(directory, 'scopes', 'cas.json'))
  assert.equal(disk.rev, 2)
  assert.equal(disk.items.length, 2)
})

test('todolist text validation counts 50 Unicode code points, not UTF-16 units', () => {
  const fifty = '😀'.repeat(49) + '界'
  assert.equal(fifty.length, 99)
  assert.equal(countText(fifty), 50)
  assert.equal(MAX_TEXT, 50)
  assert.equal(validateItem(todo('unicode-ok', fifty)).item.text, fifty)
  assert.match(validateItem(todo('unicode-long', fifty + 'x')).error, /Unicode/)
  assert.equal(countText('é'), 2, 'combining marks remain separate code points')
})

test('todolist legacy migration moves the original file once and is idempotent', async t => {
  const directory = await temporaryDirectory(t)
  const dataPath = join(directory, 'todos.json')
  const state = { rev: 4, items: [todo('legacy', 'Legacy item')] }
  await writeFile(dataPath, `${JSON.stringify(state)}\n`, 'utf8')
  const first = await migrateLegacyFile(dataPath)
  assert.equal(first.migrated, true)
  assert.equal(first.bytes, Buffer.byteLength(`${JSON.stringify(state)}\n`))
  assert.deepEqual(await loadJson(first.to), state)
  assert.deepEqual(JSON.parse(await readFile(first.backup, 'utf8')), state)
  await assert.rejects(readFile(dataPath), error => error.code === 'ENOENT')
  const second = await migrateLegacyFile(dataPath)
  assert.deepEqual(second, { migrated: false, reason: 'target-exists', target: first.to })
  const third = await migrateLegacyFile(join(directory, 'empty', 'absent.json'))
  assert.equal(third.migrated, false)
  assert.equal(third.reason, 'no-legacy')
})

test('todolist real GET/PUT routes persist writes and return 409 for stale rev', async t => {
  const directory = await temporaryDirectory(t)
  const handler = registerTodos({ dataPath: join(directory, 'todos.json') })
  const initial = await handler(request('GET'))
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), { ok: true, scope: DEFAULT_SCOPE, rev: 0, items: [] })
  const saved = await handler(request('PUT', undefined, { rev: 0, items: [todo()] }))
  assert.equal(saved.status, 200)
  const savedBody = await saved.json()
  assert.equal(savedBody.ok, true)
  assert.equal(savedBody.rev, 1)
  assert.equal(savedBody.scope, 'global')
  const onDisk = await loadJson(join(directory, 'scopes', 'global.json'))
  assert.equal(onDisk.rev, 1)
  assert.equal(onDisk.items[0].text, 'Write tests')
  const stale = await handler(request('PUT', undefined, { rev: 0, items: [todo('other')] }))
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error.code, 'dsbot-todolist/stale-rev')
  const scoped = await handler(request('PUT', 'session-a', { rev: 0, items: [todo('scoped')] }))
  assert.equal(scoped.status, 200)
  assert.equal((await scoped.json()).scope, 'session-a')
  const global = await (await handler(request('GET'))).json()
  assert.equal(global.items.length, 1)
  const other = await (await handler(request('GET', 'session-b'))).json()
  assert.deepEqual(other, { ok: true, scope: 'session-b', rev: 0, items: [] })
  const invalidScope = await handler(request('GET', '../invalid'))
  assert.equal(invalidScope.status, 400)
  assert.equal((await invalidScope.json()).error.code, 'dsbot-todolist/scope-invalid')
  assert.equal(resolveScope(request('GET')), 'global')
})
