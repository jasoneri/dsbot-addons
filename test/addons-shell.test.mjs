import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { COMPONENT_KEYS, COMPONENTS_ROUTE, ROUTES, apply, name } from '../lib/index.js'
import { COMPONENTS_EVENTS_ROUTE } from '../lib/components-store.js'
import {
  clearHostActive,
  markHostActive,
  readHostActive,
  subscribeHostActive,
} from '../lib/host-registry.js'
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

test('addons shell: root entry owns the switch route, its SSE stream, and the four-entry roster', async () => {
  assert.equal(name, 'dsbot-addons')
  assert.deepEqual(COMPONENT_KEYS, ['sidebarEnhance', 'groupTree', 'todolist'])
  assert.equal(COMPONENTS_ROUTE, '/api/dsbot-addons/components')
  assert.equal(COMPONENTS_EVENTS_ROUTE, '/api/dsbot-addons/components/events')
  assert.deepEqual(ROUTES, [COMPONENTS_ROUTE, COMPONENTS_EVENTS_ROUTE])

  const host = fakeHostCtx()
  apply(host.ctx, { componentsPath: '/tmp/dsbot-addons-unused.json' })
  assert.deepEqual(host.registrations.map(route => route.path), [COMPONENTS_ROUTE, COMPONENTS_EVENTS_ROUTE])
  assert.deepEqual(host.registrations.map(route => route.methods), [['GET', 'PUT'], ['GET']])
  assert.ok(host.registrations.every(route => route.requestBody === 'buffered'))
  host.dispose()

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
  t.after(() => host.dispose())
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

test('addons shell: host liveness subscription emits only on inactive-active transitions', t => {
  for (const key of COMPONENT_KEYS) clearHostActive(key)
  t.after(() => {
    for (const key of COMPONENT_KEYS) clearHostActive(key)
  })

  const events = []
  const unsubscribe = subscribeHostActive(snapshot => events.push(snapshot))
  const first = markHostActive('groupTree')
  assert.equal(events.length, 1)
  assert.equal(events[0].groupTree, true)

  const second = markHostActive('groupTree')
  assert.equal(events.length, 1, 'second mount (1->2) must not notify')
  second()
  assert.equal(events.length, 1, 'dispose back to one mount must not notify')
  first()
  assert.equal(events.length, 2, 'last dispose (1->0) must notify')
  assert.equal(events[1].groupTree, false)
  first()
  assert.equal(events.length, 2, 'repeated dispose must not notify')

  clearHostActive('groupTree')
  assert.equal(events.length, 2, 'clearing an absent key must not notify')
  clearHostActive('groupTree')
  assert.equal(events.length, 2)

  const forced = markHostActive('sidebarEnhance')
  assert.equal(events.length, 3)
  clearHostActive('sidebarEnhance')
  assert.equal(events.length, 4, 'clearing an active key must notify')
  forced()
  assert.equal(events.length, 4, 'dispose after a forced clear must not notify')
  unsubscribe()
  unsubscribe()

  const isolated = []
  const bad = subscribeHostActive(() => { throw new Error('boom') })
  const good = subscribeHostActive(snapshot => isolated.push(snapshot))
  const re = markHostActive('todolist')
  assert.equal(isolated.length, 1, 'a throwing listener must not block peers')
  re()
  assert.equal(isolated.length, 2)
  bad()
  bad()
  good()

  const late = markHostActive('todolist')
  assert.equal(events.length, 4)
  assert.equal(isolated.length, 2)
  late()
})

function frameReader(response) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  return {
    async next() {
      while (!buffer.includes('\n\n')) {
        const { value, done } = await reader.read()
        if (done) return null
        buffer += decoder.decode(value, { stream: true })
      }
      const cut = buffer.indexOf('\n\n')
      const frame = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      return frame
    },
    cancel() { return reader.cancel() },
  }
}

function parseEvent(frame) {
  const lines = frame.split('\n')
  const event = lines.find(line => line.startsWith('event: '))?.slice(7)
  const raw = lines.find(line => line.startsWith('data: '))?.slice(6)
  return { event, data: raw === undefined ? null : JSON.parse(raw) }
}

test('addons shell: events route sends snapshots on connect, host flips, and successful PUT', async t => {
  for (const key of COMPONENT_KEYS) clearHostActive(key)
  t.after(() => {
    for (const key of COMPONENT_KEYS) clearHostActive(key)
  })
  const directory = await temporaryDirectory(t)
  const componentsPath = join(directory, 'components.json')
  const host = fakeHostCtx()
  apply(host.ctx, { componentsPath })
  t.after(() => host.dispose())
  const events = host.registrations.find(route => route.path === COMPONENTS_EVENTS_ROUTE).fetch
  const root = host.registrations.find(route => route.path === COMPONENTS_ROUTE).fetch

  const abort = new AbortController()
  const response = await events(new Request(
    'http://dsbot.test' + COMPONENTS_EVENTS_ROUTE, { signal: abort.signal }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'text/event-stream; charset=utf-8')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const frames = frameReader(response)
  t.after(() => frames.cancel())

  const initial = parseEvent(await frames.next())
  assert.equal(initial.event, 'snapshot')
  assert.deepEqual(initial.data, {
    rev: 0,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: false, groupTree: false, todolist: false },
  })

  const release = markHostActive('groupTree')
  const mounted = parseEvent(await frames.next())
  assert.equal(mounted.event, 'snapshot')
  assert.equal(mounted.data.hostActive.groupTree, true)
  release()
  const disposed = parseEvent(await frames.next())
  assert.equal(disposed.event, 'snapshot')
  assert.equal(disposed.data.hostActive.groupTree, false)

  const put = await root(new Request('http://dsbot.test' + COMPONENTS_ROUTE, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
    body: JSON.stringify({ rev: 0, components: { sidebarEnhance: false } }),
  }))
  assert.equal(put.status, 200)
  const changed = parseEvent(await frames.next())
  assert.equal(changed.event, 'snapshot')
  assert.equal(changed.data.rev, 1)
  assert.equal(changed.data.components.sidebarEnhance, false)
  assert.equal(changed.data.hostActive.groupTree, false)

  abort.abort()
  await frames.cancel()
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

function fakeEventSources() {
  const instances = []
  class FakeEventSource {
    constructor(url, options) {
      this.url = url
      this.options = options
      this.listeners = new Map()
      this.closed = false
      instances.push(this)
    }
    addEventListener(type, listener) {
      if (!this.listeners.has(type)) this.listeners.set(type, [])
      this.listeners.get(type).push(listener)
    }
    removeEventListener(type, listener) {
      const list = this.listeners.get(type) || []
      const index = list.indexOf(listener)
      if (index >= 0) list.splice(index, 1)
    }
    close() { this.closed = true }
    emit(type, payload) {
      for (const listener of (this.listeners.get(type) || []).slice()) {
        listener({ data: JSON.stringify(payload) })
      }
    }
  }
  return { FakeEventSource, instances }
}

async function loadShell({
  EventSource: EventSourceImpl,
  fetchImpl,
  documentImpl,
  reactImpl,
  initialStorage,
} = {}) {
  const source = await readFile(clientUrl, 'utf8')
  const storage = new Map(Object.entries(initialStorage || {}))
  let definition = null
  const windowMock = {
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)) },
    },
    __ModuleLoader__: {
      load(value) { definition = value },
    },
  }
  if (documentImpl !== undefined) {
    new Function('window', 'document', 'localStorage', 'EventSource', 'fetch', source)(
      windowMock,
      documentImpl,
      windowMock.localStorage,
      EventSourceImpl,
      fetchImpl || (() => Promise.reject(new Error('offline'))),
    )
  } else {
    new Function('window', 'EventSource', 'fetch', source)(
      windowMock,
      EventSourceImpl,
      fetchImpl || (() => Promise.reject(new Error('offline'))),
    )
  }
  assert.ok(definition, 'bundle must call window.__ModuleLoader__.load')
  return definition.factory(specifier => (specifier === 'react' && reactImpl ? reactImpl : {}))
}

function lifecycleCtx() {
  const state = { live: 0, definitions: [], disposals: [], effects: [] }
  const ctx = {
    effect(effect) {
      const dispose = effect()
      if (typeof dispose === 'function') state.effects.push(dispose)
      return dispose
    },
    plugin(definition) {
      state.definitions.push(definition)
      state.live += 1
      let disposed = false
      return {
        dispose() {
          if (disposed) return
          disposed = true
          state.live -= 1
          state.disposals.push(definition.name)
        },
      }
    },
  }
  return { ctx, state }
}

test('addons shell: an SSE snapshot unmounts a component the host disables', async () => {
  const { FakeEventSource, instances } = fakeEventSources()
  const exported = await loadShell({ EventSource: FakeEventSource })
  const { ctx, state } = lifecycleCtx()
  const disposeRoot = exported.apply(ctx)

  assert.equal(state.live, 3, 'the saved switches mount all three before any event')
  assert.equal(instances.length, 1)
  assert.equal(instances[0].url, '/api/dsbot-addons/components/events')
  assert.deepEqual(instances[0].options, { withCredentials: true })

  instances[0].emit('snapshot', {
    rev: 1,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: false, todolist: true },
  })
  assert.equal(state.live, 2, 'hostActive.groupTree=false must dispose only that fibre')
  assert.deepEqual(state.disposals, ['dsbot-addons/groupTree'])
  assert.equal(state.definitions.filter(def => def.name === 'dsbot-addons/sidebarEnhance').length, 1)
  assert.equal(state.definitions.filter(def => def.name === 'dsbot-addons/todolist').length, 1)

  disposeRoot()
  assert.equal(instances[0].closed, true, 'root dispose must close the stream')

  const plain = await loadShell()
  const plainHost = lifecycleCtx()
  const disposePlain = plain.apply(plainHost.ctx)
  assert.equal(plainHost.state.live, 3, 'a missing EventSource must leave the shell usable')
  disposePlain()
})

test('addons shell: a later SSE snapshot remounts a host-enabled component without duplicates', async () => {
  const { FakeEventSource, instances } = fakeEventSources()
  const exported = await loadShell({ EventSource: FakeEventSource })
  const { ctx, state } = lifecycleCtx()
  const disposeRoot = exported.apply(ctx)

  instances[0].emit('snapshot', {
    rev: 1,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: false, todolist: true },
  })
  assert.equal(state.live, 2)

  instances[0].emit('snapshot', {
    rev: 2,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
  })
  assert.equal(state.live, 3, 'groupTree must mount again when its host entry returns')
  assert.equal(state.definitions.filter(def => def.name === 'dsbot-addons/groupTree').length, 2)
  assert.equal(state.definitions.filter(def => def.name === 'dsbot-addons/sidebarEnhance').length, 1)
  assert.equal(state.definitions.filter(def => def.name === 'dsbot-addons/todolist').length, 1)

  instances[0].emit('snapshot', {
    rev: 2,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
  })
  assert.equal(state.live, 3, 'replaying the same snapshot must not stack fibres')
  assert.equal(state.definitions.length, 4)

  disposeRoot()
})

async function groupTreeDisposeCore() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> ADDONS-GT-DISPOSE'
  const endMarker = '// <<< ADDONS-GT-DISPOSE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'ADDONS-GT-DISPOSE start marker must exist')
  assert.notEqual(end, -1, 'ADDONS-GT-DISPOSE end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  assert.match(source, /observer\.disconnect\(\);\s*addonsGtDisposeDom\(document, closePopup\)/)
  const core = source.slice(start + startMarker.length, end)
  return new Function(`${core}\nreturn { addonsGtDisposeDom }`)()
}

function fakeArtifactDocument() {
  const nodes = []
  const make = (tag, attributes = {}) => {
    const node = {
      tag,
      attrs: new Set(Object.keys(attributes)),
      removed: false,
      parentNode: null,
      remove() { this.removed = true },
      removeAttribute(name) { this.attrs.delete(name) },
      hasAttribute(name) { return this.attrs.has(name) },
    }
    nodes.push(node)
    return node
  }
  const style = make('style', { 'data-bt-tree-tt-css': '' })
  style.id = 'bt-tree-lineage-style'
  const detached = {
    count: 0,
    removeChild(child) {
      child.removed = true
      this.count += 1
    },
  }
  style.parentNode = detached
  make('section', { 'data-bt-tree-panel': '' })
  make('div', { 'data-bt-tree-state-hint': '' })
  make('div', { 'data-bt-tree-layer': 'popup' })
  make('div', { 'data-bt-tree-scrim': '' })
  const menu = make('div', { 'data-bt-tree-augmented': '' })
  menu.attrs.add('data-bt-tree-lineage-room')
  make('div', { 'data-bt-tree-row': '' })
  const markedOnly = make('div', { 'data-bt-tree-lineage-room': 'room-1' })
  const document = {
    getElementById(id) {
      return id === style.id && !style.removed ? style : null
    },
    querySelectorAll(selector) {
      return nodes.filter(node => {
        if (node.removed) return false
        if (selector === 'style[data-bt-tree-tt-css]') {
          return node.tag === 'style' && node.attrs.has('data-bt-tree-tt-css')
        }
        const attribute = selector.match(/^\[([^\]]+)\]$/)?.[1]
        return attribute ? node.attrs.has(attribute) : false
      })
    },
  }
  return { document, style, detached, markedOnly }
}

test('addons shell: group tree disposer clears injected style, panels, layers and open menus', async () => {
  const { addonsGtDisposeDom } = await groupTreeDisposeCore()
  const dom = fakeArtifactDocument()
  let closes = 0

  addonsGtDisposeDom(dom.document, () => { closes += 1 })

  assert.equal(closes, 1, 'the open popup must be closed through its store')
  for (const selector of [
    'style[data-bt-tree-tt-css]',
    '[data-bt-tree-panel]',
    '[data-bt-tree-state-hint]',
    '[data-bt-tree-layer]',
    '[data-bt-tree-scrim]',
    '[data-bt-tree-augmented]',
    '[data-bt-tree-row]',
    '[data-bt-tree-lineage-room]',
  ]) {
    assert.equal(dom.document.querySelectorAll(selector).length, 0, selector)
  }
  assert.equal(dom.style.removed, true)
  assert.equal(dom.detached.count, 1, 'the injected stylesheet must detach from head')
  assert.equal(dom.markedOnly.removed, false, 'native menus keep their node; only the marker is stripped')
  assert.equal(dom.markedOnly.hasAttribute('data-bt-tree-lineage-room'), false)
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

function createTestReact() {
  const instances = new Map()
  let activeInstance = null
  let hookCursor = 0

  function flattenChildren(items, out = []) {
    for (const item of items) {
      if (Array.isArray(item)) flattenChildren(item, out)
      else if (item !== null && item !== undefined && typeof item !== 'boolean') out.push(item)
    }
    return out
  }

  function createElement(type, props, ...children) {
    return {
      type,
      props: props || {},
      children: flattenChildren(children),
    }
  }

  function useState(initial) {
    const inst = activeInstance
    const idx = hookCursor++
    if (!(idx in inst.hooks)) {
      inst.hooks[idx] = typeof initial === 'function' ? initial() : initial
    }
    const setState = next => {
      const value = typeof next === 'function' ? next(inst.hooks[idx]) : next
      if (!Object.is(value, inst.hooks[idx])) {
        inst.hooks[idx] = value
        inst.scheduleRender()
      }
    }
    return [inst.hooks[idx], setState]
  }

  function useSyncExternalStore(subscribe, getSnapshot) {
    const inst = activeInstance
    const idx = hookCursor++
    if (!(idx in inst.hooks)) {
      const unsubscribe = subscribe(() => inst.scheduleRender())
      inst.hooks[idx] = { unsubscribe }
      if (typeof unsubscribe === 'function') inst.cleanups.push(unsubscribe)
    }
    return getSnapshot()
  }

  function useEffect(effect) {
    const inst = activeInstance
    const idx = hookCursor++
    if (!(idx in inst.hooks)) {
      inst.hooks[idx] = true
      inst.pendingEffects.push(effect)
    }
  }

  function useRef(initial) {
    const inst = activeInstance
    const idx = hookCursor++
    if (!(idx in inst.hooks)) inst.hooks[idx] = { current: initial }
    return inst.hooks[idx]
  }

  function mountRoot(RootComponent) {
    let rootTree = null
    const renderNode = (vnode, path, seenPaths) => {
      if (vnode === null || vnode === undefined || typeof vnode !== 'object') return vnode
      if (typeof vnode.type === 'function') {
        seenPaths.add(path)
        let inst = instances.get(path)
        if (!inst || inst.type !== vnode.type) {
          if (inst) inst.dispose()
          const cleanups = []
          inst = {
            type: vnode.type,
            hooks: [],
            cleanups,
            pendingEffects: [],
            scheduleRender: () => render(),
            dispose() {
              while (cleanups.length > 0) cleanups.pop()()
            },
          }
          instances.set(path, inst)
        }
        const prevInst = activeInstance
        const prevCursor = hookCursor
        activeInstance = inst
        hookCursor = 0
        let rendered
        try {
          rendered = vnode.type({ ...vnode.props, children: vnode.children })
        } finally {
          activeInstance = prevInst
          hookCursor = prevCursor
        }
        while (inst.pendingEffects.length > 0) {
          const cleanup = inst.pendingEffects.shift()()
          if (typeof cleanup === 'function') inst.cleanups.push(cleanup)
        }
        return renderNode(rendered, `${path}>fn`, seenPaths)
      }
      return {
        tag: vnode.type,
        props: vnode.props,
        children: vnode.children.map((child, idx) => renderNode(child, `${path}/${idx}`, seenPaths)),
      }
    }

    const render = () => {
      const seenPaths = new Set()
      rootTree = renderNode(createElement(RootComponent, null), 'root', seenPaths)
      for (const [path, inst] of [...instances.entries()]) {
        if (!seenPaths.has(path)) {
          inst.dispose()
          instances.delete(path)
        }
      }
      return rootTree
    }

    render()
    return {
      get tree() { return rootTree },
      render,
      unmount() {
        for (const inst of instances.values()) inst.dispose()
        instances.clear()
      },
    }
  }

  return {
    react: { createElement, useState, useSyncExternalStore, useEffect, useRef },
    mountRoot,
  }
}

function findNodes(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out
  if (predicate(node)) out.push(node)
  for (const child of node.children || []) findNodes(child, predicate, out)
  return out
}

const hasAttr = (node, name) => Boolean(node.props && Object.hasOwn(node.props, name))

test('addons shell: settings page renders components tab, sidebar-enhance settings panel, and icon', async () => {
  const { FakeEventSource, instances } = fakeEventSources()
  const { react, mountRoot } = createTestReact()
  const slotEntries = []
  const exported = await loadShell({
    EventSource: FakeEventSource,
    reactImpl: react,
    documentImpl: { documentElement: { lang: 'zh-CN' }, head: null },
    fetchImpl: url => Promise.resolve(new Response(JSON.stringify(
      url === '/api/dsbot-addons/components'
        ? {
            ok: true,
            rev: 0,
            components: { sidebarEnhance: true, groupTree: true, todolist: true },
            hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
          }
        : { ok: true, rev: 0, colors: {}, settings: {} },
    ), { status: 200, headers: { 'content-type': 'application/json' } })),
  })

  const { ctx } = lifecycleCtx()
  ctx.slots = {
    inject(name, factory) { return factory() },
    register(meta, component) {
      slotEntries.push({ meta, component })
      return () => {}
    },
  }
  const disposeRoot = exported.apply(ctx)

  const sectionEntry = slotEntries.find(entry => entry.meta.name === 'settings.section')
  const iconEntry = slotEntries.find(entry => entry.meta.name === 'settings.section.icon')
  assert.ok(sectionEntry, 'settings.section slot must be registered')
  assert.ok(iconEntry, 'settings.section.icon slot must be registered')

  // Icon uses SidebarEnhanceIcon (rect + line + rect), not the fallback path icon.
  const iconMount = mountRoot(iconEntry.component)
  assert.equal(findNodes(iconMount.tree, n => n.tag === 'line').length, 1)
  assert.equal(findNodes(iconMount.tree, n => n.tag === 'rect').length, 2)
  assert.equal(findNodes(iconMount.tree, n => n.tag === 'path').length, 0)
  iconMount.unmount()

  // Settings page starts on Components tab and lists all three components.
  const pageMount = mountRoot(sectionEntry.component)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-addons-tab'] === 'components').length, 1)
  assert.deepEqual(
    findNodes(pageMount.tree, n => Boolean(n.props?.['data-addons-component'])).map(n => n.props['data-addons-component']),
    ['sidebarEnhance', 'groupTree', 'todolist'],
  )

  // Switching to the Sidebar Enhance tab renders its full settings panel rather than null.
  const sidebarTabBtn = findNodes(pageMount.tree, n => n.props?.['data-se-addon-tab'] === 'sidebar-enhance')[0]
  assert.ok(sidebarTabBtn, 'sidebar-enhance tab button must exist')
  sidebarTabBtn.props.onClick()
  assert.equal(
    findNodes(pageMount.tree, n => n.props?.['data-se-addon-tab'] === 'sidebar-enhance')[0].props['aria-selected'],
    'true',
  )
  assert.equal(findNodes(pageMount.tree, n => hasAttr(n, 'data-ranking-switch')).length, 1)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-se-menu-cap-range'] === '1').length, 1)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-se-focus-float-group'] === '1').length, 1)
  assert.equal(findNodes(pageMount.tree, n => hasAttr(n, 'data-focus-float-switch')).length, 1)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-focus-float-range'] === 'y').length, 1)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-focus-float-range'] === 'maxh').length, 1)

  // Disabling sidebarEnhance via SSE swaps the panel for the disabled notice card.
  instances[0].emit('snapshot', {
    rev: 1,
    components: { sidebarEnhance: false, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
  })
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-addons-tab'] === 'sidebar-enhance').length, 1)
  assert.equal(findNodes(pageMount.tree, n => hasAttr(n, 'data-ranking-switch')).length, 0)

  // Host inactivity shows the host-disabled notice while user toggle remains true.
  instances[0].emit('snapshot', {
    rev: 2,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: false, groupTree: true, todolist: true },
  })
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-addons-tab'] === 'sidebar-enhance').length, 1)
  assert.equal(findNodes(pageMount.tree, n => hasAttr(n, 'data-ranking-switch')).length, 0)

  // Returning host liveness restores the Sidebar Enhance settings controls.
  instances[0].emit('snapshot', {
    rev: 3,
    components: { sidebarEnhance: true, groupTree: true, todolist: true },
    hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
  })
  assert.equal(findNodes(pageMount.tree, n => hasAttr(n, 'data-ranking-switch')).length, 1)
  assert.equal(findNodes(pageMount.tree, n => n.props?.['data-se-focus-float-group'] === '1').length, 1)

  pageMount.unmount()
  disposeRoot()
})
