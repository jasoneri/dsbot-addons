import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { COMPONENT_KEYS, COMPONENTS_ROUTE, ROUTES, name } from '../lib/index.js'
import { makeComponentsHandler } from '../lib/components-store.js'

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

test('addons shell: root orchestrator registers the eight component routes plus the switch route', () => {
  assert.equal(name, 'dsbot-addons')
  assert.deepEqual(COMPONENT_KEYS, ['sidebarEnhance', 'groupTree', 'todolist'])
  assert.equal(COMPONENTS_ROUTE, '/api/dsbot-addons/components')
  assert.deepEqual(ROUTES, [
    '/api/dsbot-sidebar-enhance/section-colors',
    '/api/dsbot-sidebar-enhance/settings',
    '/api/dsbot-group-tree/fork',
    '/api/dsbot-group-tree/merge',
    '/api/dsbot-group-tree/tree',
    '/api/dsbot-todolist/todos',
    '/api/dsbot-todolist/capture',
    '/api/dsbot-todolist/resume-mark',
    COMPONENTS_ROUTE,
  ])
})

test('addons shell: components route serves defaults, then guards actor, keys, revision and persistence', async t => {
  const directory = await temporaryDirectory(t)
  const componentsPath = join(directory, 'components.json')
  const handler = makeComponentsHandler({ componentsPath })

  const initial = await handler(componentsRequest('GET'))
  assert.equal(initial.status, 200)
  assert.deepEqual(await readJson(initial), {
    ok: true,
    rev: 0,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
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
  assert.deepEqual(JSON.parse(await readFile(componentsPath, 'utf8')), {
    rev: 1,
    components: { sidebarEnhance: false, groupTree: true, todolist: true },
  })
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
