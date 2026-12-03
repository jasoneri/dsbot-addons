import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { COMPONENT_KEYS, COMPONENTS_ROUTE, ROUTES, apply, name } from '../lib/index.js'
import { clearHostActive, readHostActive } from '../lib/host-registry.js'
import * as groupTree from '../lib/components/group-tree/index.js'
import * as sidebarEnhance from '../lib/components/sidebar-enhance/index.js'
import * as todolist from '../lib/components/todolist/index.js'

const patchUrl = new URL('../cordis.patch.yml', import.meta.url)
const clientUrl = new URL('../lib/client.js', import.meta.url)
const ACTOR_HEADER = 'x-dsbot-addons-actor'

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-addons-shell-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

function componentsRequest(method, { actor = null, body = null } = {}) {
  const headers = {}
  if (actor !== null) headers[ACTOR_HEADER] = actor
  if (body !== null) headers['content-type'] = 'application/json'
  return new Request('http://dsbot.test' + COMPONENTS_ROUTE, {
    method,
    headers,
    ...(body === null ? {} : { body: JSON.stringify(body) }),
  })
}

async function readJson(response) {
  return JSON.parse(await response.text())
}

/** Minimal Cordis context: records registrations and collects effect disposers. */
function fakeHostCtx() {
  const registrations = []
  const disposers = []
  const ctx = {
    effect(effect) {
      const dispose = effect()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    get() { return undefined },
    connection: {
      fetch: {
        register(route) {
          registrations.push(route)
          return () => {}
        },
      },
    },
  }
  return {
    ctx,
    registrations,
    dispose() {
      while (disposers.length > 0) disposers.pop()()
    },
  }
}

test('addons shell: root entry owns only the components switch route and the four-entry roster', async () => {
  assert.equal(name, 'dsbot-addons')
  assert.deepEqual(COMPONENT_KEYS, ['sidebarEnhance', 'groupTree', 'todolist'])
  assert.equal(COMPONENTS_ROUTE, '/api/dsbot-addons/components')
  assert.deepEqual(ROUTES, [COMPONENTS_ROUTE])

  const host = fakeHostCtx()
  apply(host.ctx, { componentsPath: '/tmp/dsbot-addons-unused.json' })
  assert.equal(host.registrations.length, 1)
  assert.equal(host.registrations[0].path, COMPONENTS_ROUTE)
  assert.deepEqual(host.registrations[0].methods, ['GET', 'PUT'])
  assert.equal(host.registrations[0].requestBody, 'buffered')

  const patch = await readFile(patchUrl, 'utf8')
  assert.deepEqual(
    [...patch.matchAll(/^\s+- id: (.+)$/gm)].map(match => match[1]),
    ['dsbot-addons', 'dsbot-sidebar-enhance', 'dsbot-group-tree', 'dsbot-todolist'])
  assert.deepEqual(
    [...patch.matchAll(/^\s+name: (.+)$/gm)].map(match => match[1]),
    ['dsbot-addons', 'dsbot-addons/sidebar-enhance', 'dsbot-addons/group-tree', 'dsbot-addons/todolist'])
  for (const dataPath of [
    "'/data/dsbot-sidebar-enhance/section-colors.json'",
    "'/data/dsbot-sidebar-enhance/settings.json'",
    "'/bot/memory'",
    "'/bot/dsbot-group-tree.sqlite'",
    "'/data/dsbot-todolist/todos.json'",
    "'/data/dsbot-addons/components.json'",
  ]) {
    assert.ok(patch.includes(dataPath), `patch must keep ${dataPath}`)
  }
})

test('addons shell: components route serves defaults, then guards actor, keys, revision and persistence', async t => {
  for (const key of COMPONENT_KEYS) clearHostActive(key)
  t.after(() => {
    for (const key of COMPONENT_KEYS) clearHostActive(key)
  })
  const directory = await temporaryDirectory(t)
  const componentsPath = join(directory, 'components.json')
  const host = fakeHostCtx()
  apply(host.ctx, { componentsPath })
  const handler = host.registrations[0].fetch

  const initial = await handler(componentsRequest('GET'))
  assert.equal(initial.status, 200)
  assert.deepEqual(await readJson(initial), {
    ok: true,
    rev: 0,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: false, groupTree: false, todolist: false },
  })

  const noActor = await handler(componentsRequest('PUT', {
    body: { rev: 0, components: { sidebarEnhance: false } },
  }))
  assert.equal(noActor.status, 400)
  assert.equal((await readJson(noActor)).error.code, 'dsbot-addons/actor-required')

  const unknownKey = await handler(componentsRequest('PUT', {
    actor: 'user',
    body: { rev: 0, components: { sidebar: false } },
  }))
  assert.equal(unknownKey.status, 400)
  assert.equal((await readJson(unknownKey)).error.code, 'dsbot-addons/components-invalid')

  const written = await handler(componentsRequest('PUT', {
    actor: 'user',
    body: { rev: 0, components: { sidebarEnhance: false } },
  }))
  assert.equal(written.status, 200)
  assert.deepEqual(await readJson(written), {
    ok: true,
    rev: 1,
    components: { sidebarEnhance: false, groupTree: true, todolist: true },
  })

  const stale = await handler(componentsRequest('PUT', {
    actor: 'user',
    body: { rev: 0, components: { todolist: false } },
  }))
  assert.equal(stale.status, 409)
  assert.equal((await readJson(stale)).error.code, 'dsbot-addons/stale-rev')

  const reloaded = await handler(componentsRequest('GET'))
  assert.equal(reloaded.status, 200)
  const state = await readJson(reloaded)
  assert.equal(state.rev, 1)
  assert.equal(state.components.sidebarEnhance, false)
  assert.deepEqual(state.hostActive, { sidebarEnhance: false, groupTree: false, todolist: false })
  assert.deepEqual(JSON.parse(await readFile(componentsPath, 'utf8')), {
    rev: 1,
    components: { sidebarEnhance: false, groupTree: true, todolist: true },
  })
})

test('addons shell: subpath host entries mark and clear hostActive across apply and dispose', t => {
  for (const key of COMPONENT_KEYS) clearHostActive(key)
  t.after(() => {
    for (const key of COMPONENT_KEYS) clearHostActive(key)
  })

  const sidebar = fakeHostCtx()
  sidebarEnhance.apply(sidebar.ctx, {
    dataPath: '/tmp/dsbot-addons-colors.json',
    settingsPath: '/tmp/dsbot-addons-settings.json',
  })
  assert.equal(sidebar.registrations.length, 2)
  assert.deepEqual(readHostActive(), { sidebarEnhance: true, groupTree: false, todolist: false })

  const group = fakeHostCtx()
  groupTree.apply(group.ctx, {
    memoryRoot: '/tmp/dsbot-addons-memory',
    dbPath: '/tmp/dsbot-addons-tree.sqlite',
  })
  assert.equal(group.registrations.length, 3)
  assert.deepEqual(readHostActive(), { sidebarEnhance: true, groupTree: true, todolist: false })

  const todo = fakeHostCtx()
  todolist.apply(todo.ctx, { dataPath: '/tmp/dsbot-addons-todos.json' })
  assert.equal(todo.registrations.length, 3)
  assert.deepEqual(readHostActive(), { sidebarEnhance: true, groupTree: true, todolist: true })

  sidebar.dispose()
  assert.deepEqual(readHostActive(), { sidebarEnhance: false, groupTree: true, todolist: true })

  group.dispose()
  assert.deepEqual(readHostActive(), { sidebarEnhance: false, groupTree: false, todolist: true })

  todo.dispose()
  assert.deepEqual(readHostActive(), { sidebarEnhance: false, groupTree: false, todolist: false })
})

async function switchCore() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> ADDONS-SWITCH-CORE'
  const endMarker = '// <<< ADDONS-SWITCH-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'ADDONS-SWITCH-CORE start marker must exist')
  assert.notEqual(end, -1, 'ADDONS-SWITCH-CORE end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start + startMarker.length, end)
  return new Function(`${core}\nreturn { addonsCreateSwitches }`)()
}

function mockCtx() {
  const state = { live: 0, disposed: 0, definitions: [] }
  const ctx = {
    plugin(definition) {
      const cleanups = []
      let disposed = false
      state.definitions.push(definition)
      state.live += 1
      definition.apply({
        effect(callback) {
          const dispose = callback()
          if (typeof dispose === 'function') cleanups.push(dispose)
          return dispose
        },
      })
      return {
        dispose() {
          if (disposed) return
          disposed = true
          state.live -= 1
          state.disposed += 1
          for (const dispose of cleanups) dispose()
        },
      }
    },
  }
  return { ctx, state }
}

test('addons shell: switches mount one fibre per enabled component and dispose only that fibre', async () => {
  const { addonsCreateSwitches } = await switchCore()
  const { ctx, state } = mockCtx()
  const disposals = { sidebarEnhance: 0, groupTree: 0, todolist: 0 }
  const modules = {
    sidebarEnhance: {
      inject: ['slots'],
      apply: () => () => { disposals.sidebarEnhance += 1 },
    },
    groupTree: {
      inject: ['slots', 'uiWorkspace', 'sessions'],
      apply: () => () => { disposals.groupTree += 1 },
    },
    todolist: {
      inject: [],
      apply: () => () => { disposals.todolist += 1 },
    },
  }
  const switches = addonsCreateSwitches(ctx, modules, ['sidebarEnhance', 'groupTree', 'todolist'])

  switches.setEnabled({ sidebarEnhance: true, groupTree: false, todolist: true })
  assert.equal(state.live, 2)
  assert.deepEqual(state.definitions.map(def => def.name), [
    'dsbot-addons/sidebarEnhance',
    'dsbot-addons/todolist',
  ])
  assert.deepEqual(state.definitions.map(def => def.inject), [['slots'], []])
  assert.equal(switches.isMounted('groupTree'), false)

  switches.setEnabled({ sidebarEnhance: false, groupTree: false, todolist: true })
  assert.equal(state.live, 1)
  assert.equal(disposals.sidebarEnhance, 1, 'disabling one component must not touch the other')
  assert.equal(disposals.todolist, 0)
  assert.equal(switches.isMounted('sidebarEnhance'), false)

  switches.setEnabled({ sidebarEnhance: true, groupTree: true, todolist: true })
  assert.equal(state.live, 3)
  assert.equal(state.definitions.length, 4, 're-enabling mounts a fresh fibre, enabling twice does not')
  assert.deepEqual(state.definitions[3].inject, ['slots', 'uiWorkspace', 'sessions'])

  switches.setEnabled({ sidebarEnhance: true, groupTree: true, todolist: true })
  assert.equal(state.live, 3)
  assert.equal(state.definitions.length, 4)

  switches.disposeAll()
  assert.equal(state.live, 0)
  assert.equal(disposals.sidebarEnhance, 2)
  assert.equal(disposals.groupTree, 1)
  assert.equal(disposals.todolist, 1)
})

test('addons shell: explicit host inactivity gates mounting while unknown host state stays mounted', async () => {
  const { addonsCreateSwitches } = await switchCore()
  const { ctx, state } = mockCtx()
  const disposals = { sidebarEnhance: 0, groupTree: 0, todolist: 0 }
  const modules = {
    sidebarEnhance: {
      inject: ['slots'],
      apply: () => () => { disposals.sidebarEnhance += 1 },
    },
    groupTree: {
      inject: ['slots', 'uiWorkspace', 'sessions'],
      apply: () => () => { disposals.groupTree += 1 },
    },
    todolist: {
      inject: [],
      apply: () => () => { disposals.todolist += 1 },
    },
  }
  const keys = ['sidebarEnhance', 'groupTree', 'todolist']
  const allOn = { sidebarEnhance: true, groupTree: true, todolist: true }
  const switches = addonsCreateSwitches(ctx, modules, keys)

  switches.setEnabled(allOn, { sidebarEnhance: false, groupTree: true, todolist: true })
  assert.equal(state.live, 2, 'explicit hostActive=false must not mount its component')
  assert.equal(switches.isMounted('sidebarEnhance'), false)
  assert.equal(switches.isMounted('groupTree'), true)
  assert.equal(switches.isMounted('todolist'), true)

  switches.setEnabled(allOn)
  assert.equal(state.live, 3, 'a missing hostActive map must keep switched-on components mounted')
  assert.equal(switches.isMounted('sidebarEnhance'), true)

  switches.setEnabled(allOn, {})
  assert.equal(state.live, 3, 'an empty hostActive map degrades to host-active')

  switches.setEnabled(allOn, { sidebarEnhance: false, groupTree: false, todolist: false })
  assert.equal(state.live, 0, 'explicit false unmounts the component fibre cleanly')
  assert.equal(disposals.sidebarEnhance, 1)
  assert.equal(disposals.groupTree, 1)
  assert.equal(disposals.todolist, 1)

  switches.setEnabled({ sidebarEnhance: false, groupTree: true, todolist: true }, allOn)
  assert.equal(state.live, 2, 'the user switch still wins when the host entry is active')
  assert.equal(switches.isMounted('sidebarEnhance'), false)

  switches.disposeAll()
  assert.equal(state.live, 0)
  assert.equal(disposals.sidebarEnhance, 1)
  assert.equal(disposals.groupTree, 2)
  assert.equal(disposals.todolist, 2)
})

test('addons shell: the built bundle loads as one dsbot-addons module exposing the shell inject list', async () => {
  const source = await readFile(clientUrl, 'utf8')
  let definition = null
  new Function('window', source)({
    __ModuleLoader__: {
      load(value) {
        definition = value
      },
    },
  })
  assert.ok(definition, 'bundle must call window.__ModuleLoader__.load')
  assert.equal(definition.id, 'dsbot-addons')
  const react = {
    createElement: () => null,
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    useEffect: () => {},
    useRef: value => ({ current: value }),
  }
  const exported = definition.factory(specifier => (specifier === 'react' ? react : {}))
  assert.equal(typeof exported.apply, 'function')
  assert.deepEqual(exported.inject, ['slots'])
  assert.deepEqual(exported.ADDONS_COMPONENT_KEYS, ['sidebarEnhance', 'groupTree', 'todolist'])
})
