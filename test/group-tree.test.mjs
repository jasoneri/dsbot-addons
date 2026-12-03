import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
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
  markMerged,
  openDb,
  putEdge,
} from '../packages/dsbot-group-tree/plugin/lib/db.js'
import {
  DERIVED_NAME,
  PARENT_SUMMARY_NAME,
  performFork,
} from '../packages/dsbot-group-tree/plugin/lib/fork.js'
import { performMerge } from '../packages/dsbot-group-tree/plugin/lib/merge.js'

async function temporaryDb(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-group-tree-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return join(directory, 'lineage.sqlite')
}

async function temporaryWorkspace(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-group-tree-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return {
    directory,
    memoryRoot: join(directory, 'memory'),
    dbPath: join(directory, 'lineage.sqlite'),
  }
}

async function writeGroupMemory(memoryRoot, roomId, files) {
  const directory = join(memoryRoot, 'groups', roomId)
  await mkdir(directory, { recursive: true })
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(directory, name), content, 'utf8')
  }
  return directory
}

const edge = (childRoomId, parentRoomId, index = 0) => ({
  childRoomId,
  parentRoomId,
  forkedAt: `2026-11-26T00:00:${String(index).padStart(2, '0')}.000Z`,
  prompt: `Goal for ${childRoomId}`,
})

const edgeRecord = (childRoomId, parentRoomId, index = 0) => ({
  ...edge(childRoomId, parentRoomId, index),
  status: 'active',
  mergedAt: null,
  mergeSummary: null,
  inherited: [],
})

const DEFAULT_ROOMS = [
  {
    id: 'parent',
    name: 'Parent Room',
    members: ['bot-1', 'bot-2'],
    admin: 'bot-1',
    notice: 'Parent Room notice',
    workDir: '/work/parent',
    extraDirs: ['/work/extra'],
    permission: 'default',
    mode: 'discuss',
    sectionId: 'sec-1',
  },
  { id: 'child-room', name: 'Child Room', members: ['bot-1', 'bot-2'], admin: 'bot-1' },
  { id: 'other-room', name: 'Other Room', members: ['bot-1', 'bot-2'], admin: 'bot-1' },
]

const NAMES = { parent: 'Parent Room', 'child-room': 'Child Room', 'other-room': 'Other Room' }

const PARENT_CHAT = [
  { id: 'p1', seq: 1, kind: 'user', who: 'u1', name: 'alice', text: 'Let us extract the export capability first', time: '2026-12-01T09:00:00+08:00' },
  { id: 'p2', seq: 2, kind: 'bot', who: 'b1', name: 'helper-1', text: 'The export refactor is half done', time: '2026-12-01T09:05:00+08:00' },
]

const CHILD_CHAT = [
  { id: 'c1', seq: 1, kind: 'user', who: 'u1', name: 'alice', text: 'Group filtering is complete', time: '2026-12-01T10:00:00+08:00' },
  { id: 'c2', seq: 2, kind: 'bot', who: 'b1', name: 'helper-1', text: 'Full export is still pending', time: '2026-12-01T10:05:00+08:00' },
]

function fakeBot({ rooms = DEFAULT_ROOMS, chats = {}, childId = 'child-room', fail = {} } = {}) {
  const calls = []
  return {
    calls,
    async call(endpoint, payload = {}) {
      calls.push({ endpoint, payload })
      if (fail[endpoint]) throw new Error(fail[endpoint])
      switch (endpoint) {
        case 'state':
          return {
            rooms,
            bots: [
              { id: 'bot-1', name: 'helper-1', model: 'test/model' },
              { id: 'bot-2', name: 'helper-2', model: 'test/model' },
            ],
            defaultModel: 'test/model',
            profileDefaultModel: 'test/model',
            models: [{ ref: 'test/model' }],
          }
        case 'create-room':
          return { id: childId }
        case 'room-chat':
          return { items: chats[payload.roomId] ?? [], cursor: null }
        default:
          return { ok: true }
      }
    },
  }
}

function fakeLlm({ text = 'Model-generated summary', fail = false } = {}) {
  const calls = []
  return {
    calls,
    async resolveModelInfo() {
      return { context: { window: 32000 }, reasoning: { efforts: [{ id: 'off' }] }, defaultMaxTokens: 2048 }
    },
    stream(params) {
      calls.push(params)
      return (async function* () {
        if (fail) throw new Error('model down')
        yield { type: 'text-delta', text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
}

const PARENT_MEMORY = `# Parent Room memory

## Core
- Export uses CSV format [source:room:seed]
- API must stay compatible

## Index
- [[Core]]
`

const TOPIC_DESIGN = `# Design

- Export runs through an async queue
`

const MERGE_PARENT_MEMORY = `# Parent Room memory

## Existing
- Parent already has this entry

## Index
- [[Existing]]
`

const CHILD_MEMORY = `# Child Room memory

## Progress
- Export uses CSV format [source:room:seed]
- API must stay compatible
- Parent already has this entry
- New: export supports filtering by group

## Index
- [[Progress]]
`

async function mergeWorkspace(t) {
  const workspace = await temporaryWorkspace(t)
  await writeGroupMemory(workspace.memoryRoot, 'parent', {
    'MEMORY.md': MERGE_PARENT_MEMORY,
  })
  await writeGroupMemory(workspace.memoryRoot, 'child-room', {
    'MEMORY.md': CHILD_MEMORY,
    [DERIVED_NAME]: '# Parent Room memory review\n\n- Export uses CSV format [source:room:seed]\n',
  })
  await putEdge(workspace.dbPath, {
    childRoomId: 'child-room',
    parentRoomId: 'parent',
    forkedAt: '2026-12-01T10:00:00+08:00',
    prompt: 'Split export support into a child branch',
    inherited: ['export uses csv format', 'api must stay compatible'],
  })
  return workspace
}

// --- SQLite schema and lineage -------------------------------------------------

test('group tree db: opens a WAL database with the versioned v2 edges schema', async t => {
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
    assert.match(table.sql, /status TEXT NOT NULL DEFAULT 'active'/)
    assert.match(table.sql, /inherited_json TEXT NOT NULL DEFAULT '\[\]'/)
  } finally {
    db.close()
  }
})

test('group tree db: migrates a v1 database to v2 without losing rows', async t => {
  const path = await temporaryDb(t)
  const sqlite = await import('node:sqlite')
  const DatabaseSync = sqlite.DatabaseSync ?? sqlite.default?.DatabaseSync
  const legacy = new DatabaseSync(path)
  try {
    legacy.exec('PRAGMA journal_mode = WAL')
    legacy.exec('CREATE TABLE edges (child_room_id TEXT PRIMARY KEY, parent_room_id TEXT NOT NULL, forked_at TEXT NOT NULL, prompt TEXT NOT NULL)')
    legacy.prepare('INSERT INTO edges (child_room_id, parent_room_id, forked_at, prompt) VALUES (?, ?, ?, ?)')
      .run('legacy-child', 'legacy-root', '2026-11-30T00:00:00+08:00', 'legacy goal')
    legacy.exec('PRAGMA user_version = 1')
  } finally {
    legacy.close()
  }

  const db = await openDb(path)
  try {
    assert.equal(connectionPragma(db).userVersion, 2)
    const columns = db.prepare('PRAGMA table_info(edges)').all().map(column => column.name)
    for (const name of ['status', 'merged_at', 'merge_summary', 'inherited_json']) {
      assert.ok(columns.includes(name), name)
    }
  } finally {
    db.close()
  }

  assert.deepEqual(await getEdge(path, 'legacy-child'), {
    childRoomId: 'legacy-child',
    parentRoomId: 'legacy-root',
    forkedAt: '2026-11-30T00:00:00+08:00',
    prompt: 'legacy goal',
    status: 'active',
    mergedAt: null,
    mergeSummary: null,
    inherited: [],
  })
})

test('group tree db: stores inherited entries and marks merged state', async t => {
  const path = await temporaryDb(t)
  await putEdge(path, {
    ...edge('child', 'root'),
    inherited: ['entry one', 'entry two', 'entry one'],
  })
  const stored = await getEdge(path, 'child')
  assert.deepEqual(stored.inherited, ['entry one', 'entry two'])
  assert.equal(stored.status, 'active')

  const marked = await markMerged(path, 'child', {
    mergedAt: '2026-12-01T12:00:00+08:00',
    mergeSummary: 'Merged conclusion',
  })
  assert.equal(marked.changes, 1)
  const after = await getEdge(path, 'child')
  assert.equal(after.status, 'merged')
  assert.equal(after.mergedAt, '2026-12-01T12:00:00+08:00')
  assert.equal(after.mergeSummary, 'Merged conclusion')

  const missing = await markMerged(path, 'missing', {
    mergedAt: '2026-12-01T12:00:00+08:00',
    mergeSummary: '',
  })
  assert.equal(missing.changes, 0)
})

test('group tree db: inserts edges and builds a lineage tree from sqlite', async t => {
  const path = await temporaryDb(t)
  await putEdge(path, edge('child', 'root', 0))
  await putEdge(path, edge('grandchild', 'child', 1))
  await putEdge(path, edge('sibling', 'root', 2))
  assert.deepEqual(await getEdge(path, 'child'), edgeRecord('child', 'root', 0))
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

test('group tree db: buildTree returns the whole connected subtree in one call', async t => {
  const path = await temporaryDb(t)
  await putEdge(path, edge('child', 'root', 0))
  await putEdge(path, edge('grandchild', 'child', 1))
  await putEdge(path, edge('sibling', 'root', 2))
  await markMerged(path, 'child', {
    mergedAt: '2026-12-01T12:00:00+08:00',
    mergeSummary: 'Merged conclusion',
  })
  const names = {
    root: 'Root room',
    child: 'Child room',
    grandchild: 'Leaf room',
    sibling: 'Sibling room',
  }
  const tree = await buildTree(path, 'child', { names })
  assert.equal(tree.subtree.id, 'root')
  assert.equal(tree.subtree.role, 'ancestor')
  assert.equal(tree.subtree.name, 'Root room')
  assert.equal(tree.subtree.prompt, null)
  const child = tree.subtree.children.find(node => node.id === 'child')
  assert.equal(child.role, 'self')
  assert.equal(child.status, 'merged')
  assert.equal(child.mergedAt, '2026-12-01T12:00:00+08:00')
  const grandchild = child.children.find(node => node.id === 'grandchild')
  assert.equal(grandchild.role, 'descendant')
  const sibling = tree.subtree.children.find(node => node.id === 'sibling')
  assert.equal(sibling.role, 'descendant')
  for (const node of [tree.subtree, child, grandchild, sibling]) {
    for (const key of ['id', 'name', 'prompt', 'forkedAt', 'status', 'mergedAt', 'role', 'children']) {
      assert.ok(key in node, key)
    }
  }
  assert.equal(tree.groups.length, 1)
  assert.equal(tree.groups[0].prompt, 'Goal for grandchild')
  assert.ok('status' in tree.groups[0])
  assert.ok('mergedAt' in tree.groups[0])

  const fromLeaf = await buildTree(path, 'grandchild', { names })
  assert.equal(fromLeaf.subtree.id, 'root')
  assert.equal(fromLeaf.subtree.children.find(node => node.id === 'child').role, 'ancestor')
  assert.equal(
    fromLeaf.subtree.children.find(node => node.id === 'child').children[0].role,
    'self',
  )
  const fromRoot = await buildTree(path, 'root', { names })
  assert.equal(fromRoot.subtree.role, 'self')
  assert.equal(fromRoot.subtree.children.find(node => node.id === 'child').role, 'descendant')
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

// --- Host route contract -------------------------------------------------------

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

// --- Fork ----------------------------------------------------------------------

test('group tree fork: inspect returns the default child name and carryable topics', async t => {
  const workspace = await temporaryWorkspace(t)
  await writeGroupMemory(workspace.memoryRoot, 'parent', {
    'MEMORY.md': PARENT_MEMORY,
    'design.md': TOPIC_DESIGN,
  })
  const bot = fakeBot()
  const result = await performFork(
    bot,
    { parentRoomId: 'parent', mode: 'inspect' },
    { memoryRoot: workspace.memoryRoot },
  )
  assert.equal(result.ok, true)
  assert.equal(result.verb, 'fork')
  assert.equal(result.mode, 'inspect')
  assert.equal(result.parentRoomId, 'parent')
  assert.equal(result.parentName, 'Parent Room')
  // Production appends the fixed branch suffix to the parent display name.
  assert.equal(result.defaultChildName, 'Parent Room · 分支')
  assert.deepEqual(result.topics, ['design.md'])
})

test('group tree fork: copies parent memory byte-for-byte and persists inherited entries', async t => {
  const workspace = await temporaryWorkspace(t)
  const parentDir = await writeGroupMemory(workspace.memoryRoot, 'parent', {
    'MEMORY.md': PARENT_MEMORY,
    'design.md': TOPIC_DESIGN,
  })
  const bot = fakeBot({ chats: { parent: PARENT_CHAT }, childId: 'child-fork' })
  const llm = fakeLlm({ text: 'Parent Room is splitting export support into a child branch.' })
  const result = await performFork(bot, {
    parentRoomId: 'parent',
    prompt: 'Split export support into a child branch',
    childName: 'Export Team',
    carriedTopics: ['design'],
    includeParentSummary: true,
  }, {
    memoryRoot: workspace.memoryRoot,
    dbPath: workspace.dbPath,
    llm,
    now: new Date('2026-12-01T10:00:00+08:00'),
  })

  assert.equal(result.ok, true)
  assert.equal(result.mode, 'execute')
  assert.equal(result.childRoomId, 'child-fork')
  assert.equal(result.childName, 'Export Team')
  assert.equal(result.summaryStatus, 'ok')

  const childDir = join(workspace.memoryRoot, 'groups', 'child-fork')
  assert.ok((await readFile(join(childDir, DERIVED_NAME))).equals(await readFile(join(parentDir, 'MEMORY.md'))))
  assert.equal(await readFile(join(childDir, 'design.md'), 'utf8'), TOPIC_DESIGN)
  assert.equal(await readFile(join(childDir, PARENT_SUMMARY_NAME), 'utf8'), 'Parent Room is splitting export support into a child branch.\n')

  const stored = await getEdge(workspace.dbPath, 'child-fork')
  assert.equal(stored.parentRoomId, 'parent')
  assert.deepEqual(stored.inherited, [
    'api must stay compatible',
    'export runs through an async queue',
    'export uses csv format',
  ])
  assert.equal(result.inheritedCount, 3)

  const created = bot.calls.find(call => call.endpoint === 'create-room')
  assert.deepEqual(created.payload.members, ['bot-1', 'bot-2'])
  assert.equal(created.payload.name, 'Export Team')
  assert.equal(created.payload.admin, 'bot-1')
  assert.equal(created.payload.sectionId, 'sec-1')
  const updated = bot.calls.find(call => call.endpoint === 'update-room')
  assert.equal(updated.payload.id, 'child-fork')
  assert.match(updated.payload.notice, /【父群：Parent Room/)
  assert.equal(updated.payload.workDir, '/work/parent')
  assert.deepEqual(updated.payload.extraDirs, ['/work/extra'])
  assert.equal(updated.payload.permission, 'default')
  assert.equal(updated.payload.mode, 'discuss')
  assert.ok(bot.calls.some(call => call.endpoint === 'goal-draft'))
})

test('group tree fork: default child name has no random suffix', async t => {
  const workspace = await temporaryWorkspace(t)
  await writeGroupMemory(workspace.memoryRoot, 'parent', { 'MEMORY.md': PARENT_MEMORY })
  const bot = fakeBot({ childId: 'child-default' })
  const result = await performFork(bot, {
    parentRoomId: 'parent',
    prompt: 'Default branch name',
  }, { memoryRoot: workspace.memoryRoot, dbPath: workspace.dbPath })
  assert.equal(result.childName, 'Parent Room · 分支')
})

test('group tree fork: parent summary degrades to unavailable or skipped without blocking', async t => {
  const workspace = await temporaryWorkspace(t)
  await writeGroupMemory(workspace.memoryRoot, 'parent', { 'MEMORY.md': PARENT_MEMORY })

  const withoutLlm = fakeBot({ chats: { parent: PARENT_CHAT }, childId: 'child-no-llm' })
  const unavailable = await performFork(withoutLlm, {
    parentRoomId: 'parent',
    prompt: 'Create the room without a model',
    includeParentSummary: true,
  }, { memoryRoot: workspace.memoryRoot, dbPath: workspace.dbPath })
  assert.equal(unavailable.ok, true)
  assert.equal(unavailable.summaryStatus, 'unavailable')
  assert.equal(
    (await readdir(join(workspace.memoryRoot, 'groups', 'child-no-llm'))).includes(PARENT_SUMMARY_NAME),
    false,
  )

  const withoutMessages = fakeBot({ chats: {}, childId: 'child-no-messages' })
  const skipped = await performFork(withoutMessages, {
    parentRoomId: 'parent',
    prompt: 'Create the room without messages',
    includeParentSummary: true,
  }, { memoryRoot: workspace.memoryRoot, dbPath: workspace.dbPath, llm: fakeLlm() })
  assert.equal(skipped.ok, true)
  assert.equal(skipped.summaryStatus, 'skipped')
  assert.equal(
    (await readdir(join(workspace.memoryRoot, 'groups', 'child-no-messages'))).includes(PARENT_SUMMARY_NAME),
    false,
  )
})

test('group tree fork: a failed goal draft rolls back the room, edge and files', async t => {
  const workspace = await temporaryWorkspace(t)
  await writeGroupMemory(workspace.memoryRoot, 'parent', { 'MEMORY.md': PARENT_MEMORY })
  const bot = fakeBot({
    chats: {},
    childId: 'child-rollback',
    fail: { 'goal-draft': 'goal draft down' },
  })
  await assert.rejects(
    performFork(bot, { parentRoomId: 'parent', prompt: 'Trigger rollback' }, {
      memoryRoot: workspace.memoryRoot,
      dbPath: workspace.dbPath,
    }),
    error => error.code === 'dsbot-group-tree/fork-rollback',
  )
  assert.equal(await getEdge(workspace.dbPath, 'child-rollback'), null)
  assert.ok(bot.calls.some(call => call.endpoint === 'delete-room' && call.payload.id === 'child-rollback'))
  assert.deepEqual(await readdir(join(workspace.memoryRoot, 'groups', 'child-rollback')), [])
})

// --- Merge ---------------------------------------------------------------------

test('group tree merge: preview filters net-new memories and drafts a brief', async t => {
  const workspace = await mergeWorkspace(t)
  const bot = fakeBot({ chats: { 'child-room': CHILD_CHAT } })
  const llm = fakeLlm({ text: 'Goal: filter exports by group\nKey findings: done\nOutputs: filter shipped\nOpen items: full export' })
  const preview = await performMerge(
    bot,
    { childRoomId: 'child-room', parentRoomId: 'parent' },
    { ...workspace, names: NAMES, llm },
  )
  assert.equal(preview.ok, true)
  assert.equal(preview.preview, true)
  assert.equal(preview.childName, 'Child Room')
  assert.equal(preview.parentName, 'Parent Room')
  assert.equal(preview.draftStatus, 'ok')
  assert.match(preview.draftSummary, /Key findings/)
  assert.deepEqual(preview.newMemories.map(item => item.text), ['New: export supports filtering by group'])
  assert.equal(preview.newMemories[0].normalized, 'new: export supports filtering by group')
  assert.deepEqual(preview.skippedCounts, {
    inherited: 2,
    existing: 1,
    duplicate: 0,
    total: 4,
  })
  assert.equal(bot.calls.filter(call => call.endpoint === 'memory-add').length, 0)
  assert.equal(bot.calls.filter(call => call.endpoint === 'send').length, 0)
  assert.equal(bot.calls.filter(call => call.endpoint === 'delete-room').length, 0)

  // Preview may omit parentRoomId; SQLite still supplies the direct parent.
  const derived = await performMerge(
    bot,
    { childRoomId: 'child-room' },
    { ...workspace, names: NAMES, llm },
  )
  assert.equal(derived.parentRoomId, 'parent')
  assert.equal(derived.newMemories.length, 1)
})

test('group tree merge: preview reports unavailable, empty and skipped drafts', async t => {
  const workspace = await mergeWorkspace(t)

  const withoutLlm = fakeBot({ chats: { 'child-room': CHILD_CHAT } })
  const unavailable = await performMerge(
    withoutLlm,
    { childRoomId: 'child-room', parentRoomId: 'parent' },
    { ...workspace, names: NAMES },
  )
  assert.equal(unavailable.draftStatus, 'unavailable')
  assert.equal(unavailable.draftSummary, '')

  const withoutMessages = fakeBot({ chats: {} })
  const empty = await performMerge(
    withoutMessages,
    { childRoomId: 'child-room', parentRoomId: 'parent' },
    { ...workspace, names: NAMES, llm: fakeLlm() },
  )
  assert.equal(empty.draftStatus, 'empty')

  const noDraft = fakeBot({ chats: { 'child-room': CHILD_CHAT } })
  const llm = fakeLlm()
  const skipped = await performMerge(
    noDraft,
    { childRoomId: 'child-room', parentRoomId: 'parent', draftSummary: false },
    { ...workspace, names: NAMES, llm },
  )
  assert.equal(skipped.draftStatus, 'skipped')
  assert.equal(llm.calls.length, 0)
})

test('group tree merge: apply writes selected memories silently and marks merged', async t => {
  const workspace = await mergeWorkspace(t)
  const bot = fakeBot({ chats: { 'child-room': CHILD_CHAT } })
  const preview = await performMerge(
    bot,
    { childRoomId: 'child-room', parentRoomId: 'parent' },
    { ...workspace, names: NAMES, llm: fakeLlm() },
  )
  const selected = preview.newMemories[0].text
  const applied = await performMerge(bot, {
    childRoomId: 'child-room',
    parentRoomId: 'parent',
    summary: 'Conclusion: export filtering is complete.',
    selectedMemories: [selected],
    apply: true,
  }, {
    ...workspace,
    names: NAMES,
    now: new Date('2026-12-01T12:00:00+08:00'),
  })

  assert.equal(applied.ok, true)
  assert.equal(applied.applied, true)
  assert.equal(applied.postedToParent, false)
  assert.equal(applied.status, 'merged')
  assert.equal(applied.writeCount, 1)
  const adds = bot.calls.filter(call => call.endpoint === 'memory-add')
  assert.equal(adds.length, 1)
  assert.deepEqual(adds[0].payload, { roomId: 'parent', scope: 'group', text: selected })
  assert.equal(bot.calls.filter(call => call.endpoint === 'send').length, 0)

  assert.equal(applied.handoffFile, '汇回简报-Child Room.md')
  const handoff = await readFile(join(workspace.memoryRoot, 'groups', 'parent', applied.handoffFile), 'utf8')
  assert.match(handoff, /Conclusion: export filtering is complete\./)
  assert.match(handoff, /写入记忆：1 条/)

  const stored = await getEdge(workspace.dbPath, 'child-room')
  assert.equal(stored.status, 'merged')
  assert.equal(stored.mergeSummary, 'Conclusion: export filtering is complete.')
  assert.equal(stored.mergedAt, applied.mergedAt)
})

test('group tree merge: postToParent wakes the parent chat only when requested', async t => {
  const workspace = await mergeWorkspace(t)
  const bot = fakeBot({ chats: {} })
  const applied = await performMerge(bot, {
    childRoomId: 'child-room',
    parentRoomId: 'parent',
    summary: 'Conclusion: this branch can be closed.',
    postToParent: true,
    apply: true,
  }, { ...workspace, names: NAMES })
  assert.equal(applied.postedToParent, true)
  const sends = bot.calls.filter(call => call.endpoint === 'send')
  assert.equal(sends.length, 1)
  assert.equal(sends[0].payload.sessionId, 'parent')
  assert.match(sends[0].payload.text, /Conclusion: this branch can be closed\./)
})

test('group tree merge: apply rejects non-direct parents and unknown selected memories', async t => {
  const workspace = await mergeWorkspace(t)
  await putEdge(workspace.dbPath, {
    childRoomId: 'grandchild',
    parentRoomId: 'child-room',
    forkedAt: '2026-12-01T11:00:00+08:00',
    prompt: 'Deeper branch',
  })
  const bot = fakeBot()
  await assert.rejects(
    performMerge(bot, {
      childRoomId: 'grandchild',
      parentRoomId: 'parent',
      summary: 'Cross-level merge',
      apply: true,
    }, { ...workspace, names: NAMES }),
    error => error.code === 'dsbot-group-tree/merge-apply-order',
  )
  await assert.rejects(
    performMerge(bot, {
      childRoomId: 'child-room',
      parentRoomId: 'parent',
      summary: 'Selecting a missing memory',
      selectedMemories: ['This entry is not net-new'],
      apply: true,
    }, { ...workspace, names: NAMES }),
    error => error.code === 'dsbot-group-tree/merge-preflight',
  )
  await assert.rejects(
    performMerge(bot, {
      childRoomId: 'child-room',
      parentRoomId: 'parent',
      apply: true,
    }, { ...workspace, names: NAMES }),
    error => error.code === 'dsbot-group-tree/merge-preflight',
  )
})

test('group tree merge: archive-child requires a merged edge and keeps the lineage row', async t => {
  const workspace = await mergeWorkspace(t)
  const bot = fakeBot({ chats: {} })
  await assert.rejects(
    performMerge(bot, { childRoomId: 'child-room', action: 'archive-child' }, { ...workspace }),
    error => error.code === 'dsbot-group-tree/merge-archive-forbidden',
  )
  assert.equal(bot.calls.filter(call => call.endpoint === 'delete-room').length, 0)

  await performMerge(bot, {
    childRoomId: 'child-room',
    parentRoomId: 'parent',
    summary: 'Conclusion: ready to archive.',
    apply: true,
  }, { ...workspace, names: NAMES })

  const archived = await performMerge(
    bot,
    { childRoomId: 'child-room', action: 'archive-child' },
    { ...workspace },
  )
  assert.equal(archived.ok, true)
  assert.equal(archived.archived, true)
  assert.deepEqual(
    bot.calls.filter(call => call.endpoint === 'delete-room').map(call => call.payload),
    [{ id: 'child-room' }],
  )
  const stored = await getEdge(workspace.dbPath, 'child-room')
  assert.equal(stored.status, 'merged')
})

const clientDir = new URL('../packages/dsbot-group-tree/src/client/', import.meta.url)

async function clientSources() {
  const names = (await readdir(clientDir)).filter(name => name.endsWith('.js')).sort()
  const entries = await Promise.all(names.map(async name => [
    name,
    await readFile(new URL(name, clientDir), 'utf8'),
  ]))
  return new Map(entries)
}

// Count only literal rule entries in injected CSS arrays, not comments.
function injectedCssRuleLines(source) {
  const lines = []
  const blocks = source.matchAll(/const\s+[A-Za-z_$][\w$]*CSS\s*=\s*\[([\s\S]*?)\]\s*\.join\(/g)
  for (const [, body] of blocks) {
    for (const raw of body.split('\n')) {
      const line = raw.trim()
      if (!line || line.startsWith('/*') || line.startsWith('//') || line.startsWith('*')) continue
      if (/^["'].*["'],?$/.test(line)) lines.push(line)
    }
  }
  return lines
}

test('group tree client: no custom sheet shell or settings mounts', async () => {
  const sources = await clientSources()
  assert.ok(sources.size > 0)
  for (const [name, source] of sources) {
    assert.doesNotMatch(source, /bt-tree-sheet/, name)
    assert.doesNotMatch(source, /SETTINGS_MOUNTS/, name)
    assert.doesNotMatch(source, /data-bot-tree-section/, name)
  }
})

test('group tree client: dialogs use the native ds-bot shell classes', async () => {
  const sources = await clientSources()
  const dialog = sources.get('30-popup-dialog.js')
  assert.ok(dialog)
  for (const className of [
    'bt-mem-layer', 'bt-scrim', 'bt-mem', 'bt-mem-head', 'bt-mem-body',
    'bt-mem-foot', 'bt-icon-btn', 'bt-set-section', 'bt-set-card',
    'bt-set-row', 'bt-bs-row', 'bt-bs-stack', 'bt-bs-label', 'bt-bs-input',
    'bt-bs-area', 'bt-set-hint', 'bt-soft', 'bt-soft-sm', 'bt-send', 'bt-danger',
  ]) {
    assert.match(dialog, new RegExp(className.replace('-', '\\-')), className)
  }
})

test('group tree client: injected CSS stays within the anti-drift budget', async () => {
  const sources = await clientSources()
  const rules = [...sources.values()].flatMap(injectedCssRuleLines)
  assert.ok(rules.length > 0, 'expected at least one injected CSS rule')
  assert.ok(rules.length <= 35, `injected CSS has ${rules.length} rule lines (max 35)`)
})

test('group tree client: lineage consumes one subtree response and exposes merged state', async () => {
  const sources = await clientSources()
  const api = sources.get('10-tree-api.js')
  const lineage = sources.get('50-lineage-panel.js')
  const menu = sources.get('60-context-menu.js')
  const apply = sources.get('90-apply.js')
  assert.ok(api && lineage && menu && apply)
  assert.match(api, /data\.subtree/)
  assert.equal((lineage.match(/fetchTree\(/g) || []).length, 1)
  assert.match(lineage, /已汇回/)
  assert.match(lineage, /bt-soft bt-soft-sm/)
  assert.match(lineage, /切出子群/)
  assert.match(lineage, /汇回父群/)
  assert.doesNotMatch(lineage, /model\.subtree\.name/)
  assert.match(lineage, /function selfNameOf/)
  const emptyState = lineage.slice(
    lineage.indexOf('function renderPanelState'),
    lineage.indexOf('function renderPanelSection'),
  )
  assert.match(emptyState, /kind === "empty"/)
  assert.match(emptyState, /切出子群/)
  assert.match(menu, /bt-tree-menu-row/)
  assert.match(menu, /menuButton\("merge", "汇入"/)
  assert.match(apply, /切出子群/)
  assert.doesNotMatch(apply, /injectTreeSheetCss|augmentSettings|injectMenuCss/)
})
