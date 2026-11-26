import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import * as index from '../packages/dsbot-group-tree/plugin/lib/index.js'
import {
  allEdges,
  assertAcyclic,
  buildTree,
  connectionPragma,
  DB_SCHEMA_VERSION,
  getEdge,
  LINEAGE_CYCLE_CODE,
  LINEAGE_DEPTH_CODE,
  MAX_TREE_DEPTH,
  openDb,
  putEdge,
} from '../packages/dsbot-group-tree/plugin/lib/db.js'

async function temporaryDb(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-group-tree-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return join(directory, 'lineage.sqlite')
}

const edge = (childRoomId, parentRoomId, index = 0) => ({
  childRoomId,
  parentRoomId,
  forkedAt: `2026-11-26T00:00:${String(index).padStart(2, '0')}.000Z`,
  prompt: `Goal for ${childRoomId}`,
})

test('group tree db: opens a WAL database and creates the versioned edges schema', async t => {
  const path = await temporaryDb(t)
  const db = await openDb(path)
  try {
    assert.deepEqual(connectionPragma(db), {
      busyTimeout: 5000,
      journalMode: 'wal',
      userVersion: DB_SCHEMA_VERSION,
      pid: process.pid,
    })
    const table = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='edges'").get()
    assert.match(table.sql, /child_room_id TEXT PRIMARY KEY/)
    assert.match(table.sql, /parent_room_id TEXT NOT NULL/)
  } finally {
    db.close()
  }
})

test('group tree db: inserts edges and builds a lineage tree from sqlite', async t => {
  const path = await temporaryDb(t)
  await putEdge(path, edge('child', 'root', 0))
  await putEdge(path, edge('grandchild', 'child', 1))
  await putEdge(path, edge('sibling', 'root', 2))
  assert.deepEqual(await getEdge(path, 'child'), edge('child', 'root', 0))
  assert.deepEqual((await allEdges(path)).map(row => row.childRoomId), ['child', 'grandchild', 'sibling'])
  const tree = await buildTree(path, 'grandchild', {
    names: { root: 'Root room', child: 'Child room', grandchild: 'Leaf room' },
  })
  assert.equal(tree.ok, true)
  assert.equal(tree.hasParent, true)
  assert.equal(tree.direction, 'leaf-to-root')
  assert.equal(tree.rootRoomId, 'root')
  assert.deepEqual(tree.mergeSteps.map(step => [step.fromRoomId, step.toRoomId]), [
    ['grandchild', 'child'], ['child', 'root'],
  ])
  assert.equal(tree.connectionPragma.journal_mode, 'wal')
  const root = await buildTree(path, 'root')
  assert.deepEqual(root.groups.map(group => group.childRoomId), ['child', 'sibling'])
  const secondOpen = await openDb(path)
  try {
    assert.equal(connectionPragma(secondOpen).userVersion, DB_SCHEMA_VERSION)
  } finally {
    secondOpen.close()
  }
})

test('group tree db: rejects direct and ancestry cycles', async t => {
  const path = await temporaryDb(t)
  await assert.rejects(
    putEdge(path, edge('self', 'self')),
    error => error.code === LINEAGE_CYCLE_CODE,
  )
  await putEdge(path, edge('child', 'root'))
  const db = await openDb(path)
  try {
    assert.throws(
      () => assertAcyclic(db, 'root', 'child'),
      error => error.code === LINEAGE_CYCLE_CODE,
    )
  } finally {
    db.close()
  }
})

test('group tree db: rejects ancestry deeper than MAX_TREE_DEPTH', async t => {
  const path = await temporaryDb(t)
  for (let index = 0; index <= MAX_TREE_DEPTH; index += 1) {
    await putEdge(path, edge(`node-${index + 1}`, `node-${index}`, index))
  }
  await assert.rejects(
    putEdge(path, edge('too-deep', `node-${MAX_TREE_DEPTH + 1}`, MAX_TREE_DEPTH + 1)),
    error => error.code === LINEAGE_DEPTH_CODE,
  )
  assert.equal(await getEdge(path, 'too-deep'), null)
})

test('group tree host: exports exactly the fork, merge and tree route contract', () => {
  assert.equal(index.name, 'dsbot-group-tree')
  assert.deepEqual(index.inject, ['connection'])
  assert.deepEqual(index.VERBS, ['fork', 'merge', 'tree'])
  assert.deepEqual(index.ROUTES, [
    '/api/dsbot-group-tree/fork',
    '/api/dsbot-group-tree/merge',
    '/api/dsbot-group-tree/tree',
  ])
  assert.ok(Object.isFrozen(index.VERBS))
  assert.ok(Object.isFrozen(index.ROUTES))
  assert.deepEqual(Object.keys(index).sort(), ['ROUTES', 'VERBS', 'apply', 'inject', 'name'])
})

test('group tree host: applies three authenticated fetch registrations with a minimal context', () => {
  const registrations = []
  const labels = []
  const ctx = {
    effect(effect, label) { labels.push(label); return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  index.apply(ctx, {})
  assert.deepEqual(registrations.map(route => route.path), index.ROUTES)
  assert.deepEqual(registrations.map(route => route.methods), [['POST'], ['POST'], ['POST']])
  assert.ok(registrations.every(route => route.requestBody === 'buffered'))
  assert.ok(registrations.every(route => typeof route.fetch === 'function'))
  assert.equal(labels.length, 3)
})

test('group tree host: invalid input and missing path return structured error envelopes', async t => {
  const registrations = []
  const ctx = {
    effect(effect) { return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  index.apply(ctx, {})
  const request = (verb, body) => new Request(`http://dsbot.test/api/dsbot-group-tree/${verb}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  for (const verb of index.VERBS) {
    const route = registrations.find(item => item.path.endsWith(`/${verb}`))
    const response = await route.fetch(request(verb, {}))
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.ok, false)
    assert.equal(body.verb, verb)
    assert.equal(typeof body.error.code, 'string')
    assert.equal(typeof body.error.message, 'string')
    assert.deepEqual(body.error.details, {})
  }
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-group-tree-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const pathRegistrations = []
  const pathCtx = {
    effect(effect) { return effect() },
    connection: { fetch: { register(route) { pathRegistrations.push(route); return () => {} } } },
  }
  index.apply(pathCtx, { dbPath: join(directory, 'tree.sqlite') })
  const tree = pathRegistrations.find(route => route.path.endsWith('/tree'))
  const missingMemoryRoot = await (await tree.fetch(request('tree', { roomId: 'root' }))).json()
  assert.equal(missingMemoryRoot.ok, true)
  const fork = pathRegistrations.find(route => route.path.endsWith('/fork'))
  const missingRoot = await (await fork.fetch(request('fork', {}))).json()
  assert.equal(missingRoot.error.code, 'dsbot-group-tree/memory-root-required')
})
