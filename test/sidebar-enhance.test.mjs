import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  ACTOR_HEADER,
  apply,
  resolveDataPath,
  validateActorValue,
} from '../lib/components/sidebar-enhance/index.js'

const clientUrl = new URL('../lib/client.js', import.meta.url)

async function rankApi() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> RANK-CORE'
  const endMarker = '// <<< RANK-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'RANK-CORE start marker must exist')
  assert.notEqual(end, -1, 'RANK-CORE end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start, end)
  return {
    core,
    ...new Function(`${core}\nreturn { rankCore, tierOf, tierOf2, kindRankOf }`)(),
  }
}

const api = await rankApi()

async function focusFloatDragCore() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> FF-DRAG-CORE'
  const endMarker = '// <<< FF-DRAG-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'FF-DRAG-CORE start marker must exist')
  assert.notEqual(end, -1, 'FF-DRAG-CORE end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  return { source, core: source.slice(start + startMarker.length, end) }
}

function row(id, label, domIndex, options = {}) {
  return {
    id,
    kind: options.kind ?? 'bot',
    label,
    domIndex,
    unreadSignal: Boolean(options.unreadSignal),
    ...(options.sectionIndex !== undefined ? { sectionIndex: options.sectionIndex } : {}),
    ...(options.tierOverride !== undefined ? { tierOverride: options.tierOverride } : {}),
  }
}

function visual(items) {
  const orders = api.rankCore(items)
  assert.equal(orders.length, items.length)
  assert.deepEqual(orders.slice().sort((a, b) => a - b), items.map((_, index) => index + 1))
  return items
    .map((item, index) => ({ id: item.id, order: orders[index] }))
    .sort((a, b) => a.order - b.order)
    .map(item => item.id)
}

function tiers(items) {
  return items.map(item => [item.id, api.tierOf2(item)])
}

test('RANK-CORE: zero rows', () => {
  assert.deepEqual(api.rankCore([]), [])
  assert.deepEqual(visual([]), [])
})

test('RANK-CORE: one Chinese ask row', () => {
  const item = row('ask-zh', 'Alpha, 等你回答', 0)
  assert.deepEqual(visual([item]), ['ask-zh'])
  assert.equal(api.tierOf2(item), 6)
  assert.equal(api.tierOf('Alpha, 等你回答'), 3)
})

test('RANK-CORE: one English approval row', () => {
  const item = row('approval-en', 'Deploy Bot, Waiting for your approval', 0)
  assert.deepEqual(visual([item]), ['approval-en'])
  assert.equal(api.tierOf2(item), 7)
  assert.equal(api.tierOf('Deploy Bot, Waiting for your approval'), 4)
})

test('RANK-CORE: working alone is ordinary', () => {
  const item = row('work-only', 'Worker Bot, Working', 0)
  assert.deepEqual(visual([item]), ['work-only'])
  assert.equal(api.tierOf2(item), 8)
  assert.equal(api.tierOf('Worker Bot, Working'), 5)
})

test('RANK-CORE: unknown kind is ordinary', () => {
  const item = row('unknown-kind', 'bot, plain', 0, { kind: 'mystery' })
  assert.deepEqual(visual([item]), ['unknown-kind'])
  assert.equal(api.tierOf2(item), 8)
})

test('RANK-CORE: fixed unread, ask, approval, ordinary queue', () => {
  const items = [
    row('plain', 'Room, 普通', 4),
    row('approval', 'Room, 等你批准', 3),
    row('ask', 'Room, 等你回答', 2),
    row('unread', 'Room, 有未读', 1, { unreadSignal: true }),
  ]
  assert.deepEqual(visual(items), ['unread', 'ask', 'approval', 'plain'])
  assert.deepEqual(tiers(items), [['plain', 8], ['approval', 7], ['ask', 6], ['unread', 5]])
})

test('RANK-CORE: approval never interleaves with ask', () => {
  const items = [
    row('approval-new', 'Dev, Waiting for your approval', 1),
    row('ask-old', 'Lead, Waiting for your answer', 4),
    row('approval-old', 'Ops, Waiting for your approval', 3),
    row('ask-new', 'QA, Waiting for your answer', 2),
    row('plain', 'Plain', 5),
  ]
  assert.deepEqual(visual(items), ['ask-new', 'ask-old', 'approval-new', 'approval-old', 'plain'])
})

test('RANK-CORE: pinned group precedes the unpinned queue', () => {
  const items = [
    row('non-unread', 'Room, 有未读', 0, { unreadSignal: true }),
    row('pin-plain', 'PinnedRoom, 已置顶', 0),
    row('non-ask', 'Room, 等你回答', 0),
    row('pin-approval', 'PinnedRoom, 已置顶, 等你批准', 0),
    row('non-approval', 'Room, 等你批准', 0),
    row('pin-ask', 'PinnedRoom, 已置顶, 等你回答', 0),
    row('plain', 'Room, 普通', 0),
    row('pin-unread', 'PinnedRoom, 已置顶, 有未读', 0, { unreadSignal: true }),
  ]
  assert.deepEqual(visual(items), [
    'pin-unread', 'pin-ask', 'pin-approval', 'pin-plain',
    'non-unread', 'non-ask', 'non-approval', 'plain',
  ])
  assert.deepEqual(tiers(items), [
    ['non-unread', 5], ['pin-plain', 4], ['non-ask', 6], ['pin-approval', 3],
    ['non-approval', 7], ['pin-ask', 2], ['plain', 8], ['pin-unread', 1],
  ])
})

test('RANK-CORE: working adds no tier', () => {
  const items = [
    row('work-only', 'Lead, 进行中', 1), row('plain', 'Room, 普通', 2),
    row('work-unread', 'Lead, 进行中, 有未读', 3, { unreadSignal: true }),
    row('unread', 'Room, 有未读', 4, { unreadSignal: true }),
    row('work-ask', 'Lead, 进行中, 等你回答', 5), row('ask', 'Room, 等你回答', 6),
    row('work-approval', 'Lead, 进行中, 等你批准', 7), row('approval', 'Room, 等你批准', 8),
  ]
  assert.deepEqual(visual(items), [
    'work-unread', 'unread', 'work-ask', 'ask', 'work-approval', 'approval', 'work-only', 'plain',
  ])
  assert.deepEqual(tiers(items), [
    ['work-only', 8], ['plain', 8], ['work-unread', 5], ['unread', 5],
    ['work-ask', 6], ['ask', 6], ['work-approval', 7], ['approval', 7],
  ])
  assert.equal(api.tierOf2(row('work-en', 'Bot, Working', 0)), 8)
})

test('RANK-CORE: DOM unread signal and bilingual label fallback', () => {
  const items = [
    row('approval', 'bot, 等你批准', 1),
    row('dom-unread', 'bot, no label', 2, { unreadSignal: true }),
    row('plain', 'bot, no label', 3),
    row('label-unread-zh', 'bot, 有未读', 4),
    row('ask', 'bot, 等你回答', 5),
    row('label-unread-en', 'bot, Unread activity', 6),
  ]
  assert.deepEqual(visual(items), [
    'dom-unread', 'label-unread-zh', 'label-unread-en', 'ask', 'approval', 'plain',
  ])
  assert.deepEqual(tiers(items), [
    ['approval', 7], ['dom-unread', 5], ['plain', 8],
    ['label-unread-zh', 5], ['ask', 6], ['label-unread-en', 5],
  ])
})

test('RANK-CORE: Chinese and English share one queue', () => {
  const items = [
    row('approval-zh', 'bot, 等你批准', 1),
    row('ask-en', 'bot, Waiting for your answer', 2),
    row('unread-zh', 'bot, 有未读', 3, { unreadSignal: true }),
    row('approval-en', 'bot, Waiting for your approval', 4),
    row('ask-zh', 'bot, 等你回答', 5),
    row('unread-en', 'bot, Unread activity', 6, { unreadSignal: true }),
    row('plain', 'bot, plain', 7),
  ]
  assert.deepEqual(visual(items), [
    'unread-zh', 'unread-en', 'ask-en', 'ask-zh', 'approval-zh', 'approval-en', 'plain',
  ])
})

test('RANK-CORE: ask wins when both ask and approval tokens exist', () => {
  const items = [
    row('both', 'bot, 等你回答, 等你批准', 0),
    row('ask', 'bot, 等你回答', 1),
    row('approval', 'bot, 等你批准', 2),
  ]
  assert.deepEqual(visual(items), ['both', 'ask', 'approval'])
  assert.equal(api.tierOf('bot, 等你回答, 等你批准'), 3)
})

test('RANK-CORE: legacy tierOf mirrors pin and signal order', () => {
  const labels = [
    ['pin-zh', '已置顶'], ['pin-en', 'Pinned'], ['unread-zh', '有未读'],
    ['unread-en', 'Unread activity'], ['ask-zh', '等你回答'],
    ['ask-en', 'Waiting for your answer'], ['approval-zh', '等你批准'],
    ['approval-en', 'Waiting for your approval'], ['working-zh', '进行中'],
    ['working-en', 'Working'], ['plain', '普通'],
  ]
  assert.deepEqual(labels.map(([id, label]) => [id, api.tierOf(`Bot, ${label}`)]), [
    ['pin-zh', 1], ['pin-en', 1], ['unread-zh', 2], ['unread-en', 2],
    ['ask-zh', 3], ['ask-en', 3], ['approval-zh', 4], ['approval-en', 4],
    ['working-zh', 5], ['working-en', 5], ['plain', 5],
  ])
})

test('RANK-CORE: kindRankOf boundaries do not group rankCore output', () => {
  assert.deepEqual(
    ['room', 'bot', 'agent', 'mystery'].map(kind => api.kindRankOf(kind)),
    [0, 1, 2, 3],
  )
  const items = [
    row('unknown', 'unknown', 0, { kind: 'mystery' }),
    row('room', 'room', 1, { kind: 'room' }),
  ]
  assert.deepEqual(visual(items), ['unknown', 'room'])
})

test('RANK-CORE: grouped ordinary rows precede an ungrouped pin', () => {
  const items = [
    row('ung-pin', 'PinnedRoom, 已置顶', 0, { sectionIndex: null }),
    row('ung-plain', 'Room, 普通', 1, { sectionIndex: null }),
    row('g-plain', 'SectionRoom, 普通', 2, { sectionIndex: 0 }),
    row('g-unread', 'SectionRoom, 有未读', 3, { sectionIndex: 0, unreadSignal: true }),
  ]
  assert.deepEqual(visual(items), ['g-unread', 'g-plain', 'ung-pin', 'ung-plain'])
})

test('RANK-CORE: sections keep independent queues', () => {
  const items = [
    row('s0-plain', 'S0, 普通', 0, { sectionIndex: 0 }),
    row('s1-unread', 'S1, 有未读', 1, { sectionIndex: 1, unreadSignal: true }),
    row('s0-ask', 'S0, 等你回答', 2, { sectionIndex: 0 }),
    row('s1-plain', 'S1, 普通', 3, { sectionIndex: 1 }),
    row('s0-pin', 'S0, 已置顶', 4, { sectionIndex: 0 }),
  ]
  assert.deepEqual(visual(items), ['s0-pin', 's0-ask', 's0-plain', 's1-unread', 's1-plain'])
})

test('RANK-CORE: section head leads only its own members', () => {
  const items = [
    row('head-1', '', 0, { sectionIndex: 1, tierOverride: 0 }),
    row('m1-pin', 'S1, 已置顶', 1, { sectionIndex: 1 }),
    row('head-0', '', 2, { sectionIndex: 0, tierOverride: 0 }),
    row('m0-plain', 'S0, 普通', 3, { sectionIndex: 0 }),
  ]
  assert.deepEqual(visual(items), ['head-0', 'm0-plain', 'head-1', 'm1-pin'])
})

test('RANK-CORE: missing sectionIndex falls to the ungrouped tail', () => {
  const items = [
    row('tail-nosec', 'PinnedRoom, 已置顶', 0),
    row('grouped', 'SectionRoom, 普通', 1, { sectionIndex: 0 }),
  ]
  assert.deepEqual(visual(items), ['grouped', 'tail-nosec'])
})

test('RANK-CORE: extracted core has no browser dependencies', () => {
  assert.match(api.core, /function rankCore\(items\)/)
  assert.match(api.core, /function tierOf2\(item\)/)
  assert.doesNotMatch(api.core, /\bdocument\s*\.|window\s*\.|localStorage/)
})

test('RANK-CORE: split ask and approval tokens have no work tier', () => {
  assert.match(api.core, /var ASK_TOKENS/)
  assert.match(api.core, /var APPROVAL_TOKENS/)
  assert.doesNotMatch(api.core, /WORK_TOKENS/)
})

test('focus-float: removing the layer mid-drag ends the drag, unbinds listeners and writes no setting', async () => {
  const { source, core } = await focusFloatDragCore()
  const added = []
  const removed = []
  const listeners = {}
  const fakeWindow = {
    addEventListener(type, fn, capture) {
      listeners[type] = { fn, capture }
      added.push(type)
    },
    removeEventListener(type) {
      removed.push(type)
    },
  }
  const writes = []
  const drag = new Function(
    'window',
    'SE_FF_DRAGGING_ATTR',
    'seFocusFloatWriteY',
    'seFfLayout',
    'seFfDragBand',
    'seFfTopToYPct',
    'seFfDragState',
    `${core}
return {
  bind: seFfBindDragListeners,
  end: seFfEndDrag,
  lost: seFfOnDragLostCapture,
  getState: function () { return seFfDragState; },
  setState: function (next) { seFfDragState = next; }
}`
  )(fakeWindow, 'data-se-ff-dragging', pct => writes.push(pct), () => {}, () => ({ minTop: 0, maxTop: 1000 }), () => 50, null)

  const attrs = new Set(['data-se-ff-dragging'])
  const layer = {
    isConnected: true,
    style: {},
    hasAttribute: name => attrs.has(name),
    removeAttribute: name => attrs.delete(name),
    setAttribute: (name, value) => attrs.set(name, value),
  }
  const handle = { hasPointerCapture: () => true, releasePointerCapture: () => {} }

  // Layer removed mid-drag: the remove/disable path calls seFfEndDrag(false).
  drag.bind()
  assert.deepEqual(added, ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'])
  drag.setState({ layer, handle, pointerId: 7, startClientY: 100, startTop: 50, dragH: 40, dragVh: 800, curTop: 90, moved: true })
  layer.isConnected = false
  drag.end(false)
  assert.equal(drag.getState(), null)
  assert.deepEqual(removed.sort(), ['lostpointercapture', 'pointercancel', 'pointermove', 'pointerup'])
  assert.equal(writes.length, 0, 'cancel path must not write the Y setting')
  assert.equal(attrs.has('data-se-ff-dragging'), false, 'dragging attribute must be cleared')

  // Idempotent: a repeat call neither unbinds again nor writes the setting.
  const removedBefore = removed.length
  drag.end(false)
  assert.equal(removed.length, removedBefore, 'repeat end must not unbind twice')
  assert.equal(writes.length, 0, 'repeat end must not write the Y setting')

  // Losing pointer capture in the browser also ends the drag.
  drag.bind()
  drag.setState({ layer, handle, pointerId: 9, startClientY: 0, startTop: 50, dragH: 40, dragVh: 800, curTop: 60, moved: true })
  drag.lost({ pointerId: 9 })
  assert.equal(drag.getState(), null)
  assert.equal(writes.length, 0)

  // The remove/disable path really calls seFfEndDrag(false).
  const teardownStart = source.indexOf('if (!enabled || rooms.length === 0) {')
  assert.notEqual(teardownStart, -1, 'syncFocusFloat teardown block must exist')
  const teardown = source.slice(teardownStart, source.indexOf('return;', teardownStart))
  assert.match(teardown, /seFfEndDrag\(false\)/, 'remove/disable path must end the drag')
})

test('sidebar host: resolveDataPath accepts only explicit absolute paths', () => {
  assert.equal(resolveDataPath({ dataPath: '/tmp/dsbot-test/colors.json' }), '/tmp/dsbot-test/colors.json')
  for (const config of [undefined, null, {}, { dataPath: '' }, { dataPath: 'relative.json' }, { dataPath: 1 }]) {
    assert.throws(() => resolveDataPath(config), /dataPath/)
  }
})

test('sidebar host: actor values are explicit and trimmed', () => {
  assert.equal(validateActorValue(' user '), 'user')
  assert.equal(validateActorValue('用户'), '用户')
  for (const value of [undefined, null, '', '   ', 1, {}]) assert.equal(validateActorValue(value), null)
})

test('sidebar host: real GET/PUT CAS route uses temporary plugin storage', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-sidebar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const dataPath = join(directory, 'nested', 'section-colors.json')
  const registrations = []
  const effects = []
  const ctx = {
    effect(effect, label) { effects.push({ effect, label }); return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  apply(ctx, { dataPath, settingsPath: join(directory, 'nested', 'settings.json') })
  assert.equal(effects.length, 1)
  assert.equal(registrations.length, 2)
  assert.deepEqual(
    registrations.map(r => r.path),
    ['/api/dsbot-sidebar-enhance/section-colors', '/api/dsbot-sidebar-enhance/settings'])
  assert.deepEqual(registrations[0].methods, ['GET', 'PUT'])
  const handler = registrations[0].fetch
  const get = async () => handler(new Request('http://dsbot.test/api/dsbot-sidebar-enhance/section-colors'))
  const put = (body, rev = body.rev) => handler(new Request(
    'http://dsbot.test/api/dsbot-sidebar-enhance/section-colors',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
      body: JSON.stringify({ ...body, rev }),
    },
  ))

  const initial = await get()
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), { ok: true, rev: 0, colors: {} })
  const set = await put({ op: 'set', id: 'section.a', hex: '#F0E442', rev: 0 })
  assert.equal(set.status, 200)
  assert.deepEqual(await set.json(), { ok: true, rev: 1, colors: { 'section.a': '#f0e442' } })
  assert.equal(JSON.parse(await readFile(dataPath, 'utf8')).rev, 1)
  const stale = await put({ op: 'clear', id: 'section.a', rev: 0 })
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error.code, 'dsbot-sidebar-enhance/stale-rev')
  const missingActor = await handler(new Request(
    'http://dsbot.test/api/dsbot-sidebar-enhance/section-colors',
    { method: 'PUT', body: JSON.stringify({ op: 'clear', id: 'section.a', rev: 1 }) },
  ))
  assert.equal(missingActor.status, 400)
  assert.equal((await missingActor.json()).error.code, 'dsbot-sidebar-enhance/actor-required')
  const clear = await put({ op: 'clear', id: 'section.a', rev: 1 })
  assert.equal(clear.status, 200)
  assert.deepEqual(await clear.json(), { ok: true, rev: 2, colors: {} })
  assert.equal((await (await get()).json()).rev, 2)
})

test('sidebar host: settings GET/PUT CAS route persists the eight keys', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-sidebar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const dataPath = join(directory, 'nested', 'section-colors.json')
  const settingsPath = join(directory, 'nested', 'settings.json')
  const registrations = []
  const effects = []
  const ctx = {
    effect(effect, label) { effects.push({ effect, label }); return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  apply(ctx, { dataPath, settingsPath })
  const handler = registrations[1].fetch
  const settingsUrl = 'http://dsbot.test/api/dsbot-sidebar-enhance/settings'
  const get = async () => handler(new Request(settingsUrl))
  const put = (body, actor = 'user') => handler(new Request(settingsUrl, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', [ACTOR_HEADER]: actor },
    body: JSON.stringify(body),
  }))

  const initial = await get()
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), { ok: true, rev: 0, settings: {} })
  const merge = await put({
    rev: 0,
    settings: {
      'focus-float-enabled': false,
      'focus-float-rooms': ['room.1', 'room.2', 'room.1'],
      'focus-float-y': 50.4,
      'focus-float-height': 70,
      'hidden-sections': ['sec.a'],
      'suppress-collapsed-unread': true,
      'menu-sec-cap': 8,
      'rank-enabled': false,
    },
  })
  assert.equal(merge.status, 200)
  const merged = await merge.json()
  assert.equal(merged.rev, 1)
  assert.deepEqual(merged.settings, {
    'focus-float-enabled': false,
    'focus-float-rooms': ['room.1', 'room.2'],
    'focus-float-y': 50,
    'focus-float-height': 70,
    'hidden-sections': ['sec.a'],
    'suppress-collapsed-unread': true,
    'menu-sec-cap': 8,
    'rank-enabled': false,
  })
  assert.equal(JSON.parse(await readFile(settingsPath, 'utf8')).rev, 1)
  const stale = await put({ rev: 0, settings: { 'menu-sec-cap': 5 } })
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error.code, 'dsbot-sidebar-enhance/stale-rev')
  const partial = await put({ rev: 1, settings: { 'menu-sec-cap': 5 } })
  assert.equal(partial.status, 200)
  const afterPartial = await (await get()).json()
  assert.equal(afterPartial.rev, 2)
  assert.equal(afterPartial.settings['menu-sec-cap'], 5)
  assert.equal(afterPartial.settings['focus-float-height'], 70)
  const unknownKey = await put({ rev: 2, settings: { 'not-a-key': true } })
  assert.equal(unknownKey.status, 400)
  assert.equal((await unknownKey.json()).error.code, 'dsbot-sidebar-enhance/settings-invalid')
  const outOfRange = await put({ rev: 2, settings: { 'focus-float-y': 200 } })
  assert.equal(outOfRange.status, 400)
  const badList = await put({ rev: 2, settings: { 'focus-float-rooms': ['bad id!'] } })
  assert.equal(badList.status, 400)
  const noActor = await handler(new Request(settingsUrl, {
    method: 'PUT', body: JSON.stringify({ rev: 2, settings: {} }),
  }))
  assert.equal(noActor.status, 400)
  assert.equal((await noActor.json()).error.code, 'dsbot-sidebar-enhance/actor-required')
  const removed = await handler(new Request(settingsUrl, { method: 'DELETE' }))
  assert.equal(removed.status, 404)
  // colors route untouched by the settings patch and vice versa.
  const colorsHandler = registrations[0].fetch
  const colorsGet = await colorsHandler(new Request('http://dsbot.test/api/dsbot-sidebar-enhance/section-colors'))
  assert.deepEqual(await colorsGet.json(), { ok: true, rev: 0, colors: {} })
})

async function loadSecMoveHarness(options = {}) {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> SEC-MOVE-ROW'
  const endMarker = '// <<< SEC-MOVE-ROW'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'SEC-MOVE-ROW start marker must exist')
  assert.notEqual(end, -1, 'SEC-MOVE-ROW end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start + startMarker.length, end)

  class FakeEl {
    constructor(tagName, ownerDoc) {
      this.tagName = String(tagName || 'div').toUpperCase()
      this.nodeType = 1
      this.ownerDocument = ownerDoc
      this.attributes = new Map()
      this.children = []
      this.parentNode = null
      this.listeners = new Map()
      this.disabled = false
      this.hidden = false
      this.textContent = ''
      this.type = ''
      this.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }
      this.scrollTop = 0
      this.scrollHeight = 0
      this.clientHeight = 0
      this.classList = {
        contains: (name) => String(this.getAttribute('class') || '').split(/\s+/).includes(name),
      }
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === this.ownerDocument.body) return true
        cur = cur.parentNode
      }
      return false
    }
    get nextSibling() {
      if (!this.parentNode) return null
      const idx = this.parentNode.children.indexOf(this)
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null
    }
    get nextElementSibling() {
      return this.nextSibling
    }
    set className(v) { this.setAttribute('class', v) }
    get className() { return this.getAttribute('class') || '' }
    setAttribute(k, v) { this.attributes.set(String(k), String(v)) }
    getAttribute(k) { return this.attributes.has(String(k)) ? this.attributes.get(String(k)) : null }
    hasAttribute(k) { return this.attributes.has(String(k)) }
    closest(sel) {
      const cls = String(sel).replace(/^\./, '')
      let cur = this
      while (cur) {
        if (cur.classList && cur.classList.contains(cls)) return cur
        cur = cur.parentNode
      }
      return null
    }
    removeAttribute(k) { this.attributes.delete(String(k)) }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.push(child)
      return child
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child)
      const idx = this.children.indexOf(ref)
      if (idx === -1) return this.appendChild(child)
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.splice(idx, 0, child)
      return child
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) {
        this.children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this)
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      list.push(fn)
      this.listeners.set(type, list)
    }
    dispatchEvent(evt) {
      let cur = this
      let stopped = false
      const event = Object.assign({
        target: this,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true },
        stopPropagation() { stopped = true },
      }, evt || {})
      while (cur) {
        const list = cur.listeners.get(event.type) || []
        for (const fn of list) fn.call(cur, event)
        if (stopped) break
        cur = cur.parentNode
      }
      return !event.defaultPrevented
    }
    click() {
      if (this.disabled) return
      this.dispatchEvent({ type: 'click' })
    }
    focus() {
      this.ownerDocument.activeElement = this
    }
    getBoundingClientRect() {
      return this.rect
    }
    scrollTo({ top }) {
      this.scrollTop = top
    }
    _matchesSimple(sel) {
      const s = sel.trim()
      if (s === '[data-se-sec-move-row]') return this.hasAttribute('data-se-sec-move-row')
      if (s === '[data-se-sec-move]') return this.hasAttribute('data-se-sec-move')
      if (s === '[data-se-sec-move="up"]') return this.getAttribute('data-se-sec-move') === 'up'
      if (s === '[data-se-sec-move="down"]') return this.getAttribute('data-se-sec-move') === 'down'
      if (s === '[data-se-sec-move-rank]') return this.hasAttribute('data-se-sec-move-rank')
      if (s === '[data-se-move-native-hidden]') return this.hasAttribute('data-se-move-native-hidden')
      if (s === '.bt-menu-sep') return this.classList.contains('bt-menu-sep')
      if (s === '.bt-menu-label') return this.classList.contains('bt-menu-label')
      if (s === '.bt-rail-sec-div') return this.classList.contains('bt-rail-sec-div')
      if (s === '.bt-rail-sec') return this.classList.contains('bt-rail-sec')
      if (s === '.bt-sec') return this.classList.contains('bt-sec')
      if (s === '.bt-menu-colors [role=menuitem]') {
        return this.getAttribute('role') === 'menuitem' && this.parentNode && this.parentNode.classList.contains('bt-menu-colors')
      }
      if (s === 'path') return this.tagName === 'PATH'
      return false
    }
    _matches(selector) {
      return selector.split(',').some(part => this._matchesSimple(part))
    }
    querySelectorAll(selector) {
      const out = []
      const walk = (node) => {
        for (const c of node.children) {
          if (c._matches(selector)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null
    }
  }

  const doc = {
    documentElement: { lang: options.lang ?? 'zh-CN' },
    activeElement: null,
    body: null,
    createElement(tag) { return new FakeEl(tag, doc) },
    createElementNS(_ns, tag) { return new FakeEl(tag, doc) },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel) },
    querySelector(sel) { return doc.body.querySelector(sel) },
  }
  doc.body = new FakeEl('body', doc)

  let truthState = options.truth || null
  let listEl = options.listEl || null
  let jumpRefreshCalls = 0
  const rafQueue = []

  const apiObj = new Function(
    'document',
    'seMenuSecTruth',
    'seScrollJumpList',
    'seScrollJumpRefresh',
    'requestAnimationFrame',
    `${core}
    return {
      SE_MOVE_UP_D,
      SE_MOVE_DOWN_D,
      seMoveIsOccluded,
      seMoveComputeScrollTop,
      seMoveScrollSectionToTop,
      seMoveSync,
      seMoveReconcile,
      seMoveDisposeDom,
      seMoveStateFor,
    }`,
  )(
    doc,
    () => truthState,
    () => listEl,
    () => { jumpRefreshCalls += 1 },
    (fn) => { rafQueue.push(fn); return rafQueue.length },
  )

  return {
    doc,
    FakeEl,
    api: apiObj,
    setTruth(next) { truthState = next },
    setList(next) { listEl = next },
    getJumpRefreshCalls() { return jumpRefreshCalls },
    flushRaf() {
      while (rafQueue.length > 0) rafQueue.shift()()
    },
  }
}

function makeNativeMoveBtn(doc, label) {
  const btn = doc.createElement('button')
  btn.setAttribute('role', 'menuitem')
  btn.setAttribute('aria-label', label)
  return btn
}

test('SEC-MOVE-ROW: renders paired row for >=2 sections, drops for <=1, distinguishes arrows, and hides native nodes without removal', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  const nativeUp = makeNativeMoveBtn(h.doc, '上移分组')
  const nativeDown = makeNativeMoveBtn(h.doc, '下移分组')
  const sep = h.doc.createElement('div')
  sep.className = 'bt-menu-sep'
  const danger = h.doc.createElement('div')
  danger.className = 'bt-danger'
  menu.appendChild(nativeUp)
  menu.appendChild(nativeDown)
  menu.appendChild(sep)
  menu.appendChild(danger)
  h.doc.body.appendChild(menu)

  h.setTruth({
    kind: 'section',
    sectionId: 'sec-b',
    roster: { sections: [{ id: 'sec-a' }, { id: 'sec-b' }, { id: 'sec-c' }] },
    actions: { reorderSections: async () => {} },
  })

  assert.equal(h.api.seMoveReconcile(menu), 1)
  const row = menu.querySelector('[data-se-sec-move-row]')
  assert.ok(row)
  assert.equal(menu.children.indexOf(row), menu.children.indexOf(sep) - 1)
  const upBtn = row.querySelector('[data-se-sec-move="up"]')
  const downBtn = row.querySelector('[data-se-sec-move="down"]')
  assert.equal(upBtn.querySelector('path').getAttribute('d'), h.api.SE_MOVE_UP_D)
  assert.equal(downBtn.querySelector('path').getAttribute('d'), h.api.SE_MOVE_DOWN_D)
  assert.notEqual(h.api.SE_MOVE_UP_D, h.api.SE_MOVE_DOWN_D)
  assert.equal(nativeUp.parentNode, menu)
  assert.equal(nativeDown.parentNode, menu)
  assert.equal(nativeUp.hasAttribute('data-se-move-native-hidden'), true)
  assert.equal(nativeDown.hasAttribute('data-se-move-native-hidden'), true)

  h.setTruth({
    kind: 'section',
    sectionId: 'sec-a',
    roster: { sections: [{ id: 'sec-a' }] },
    actions: { reorderSections: async () => {} },
  })
  assert.equal(h.api.seMoveReconcile(menu), 1)
  assert.equal(menu.querySelector('[data-se-sec-move-row]'), null)
  assert.equal(nativeUp.parentNode, menu)
})

test('SEC-MOVE-ROW: row sits after the color palette and before the danger block', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  const sepTop = h.doc.createElement('div')
  sepTop.className = 'bt-menu-sep'
  const palette = h.doc.createElement('div')
  palette.className = 'bt-menu-colors'
  const nativeUp = makeNativeMoveBtn(h.doc, '上移分组')
  const sepDanger = h.doc.createElement('div')
  sepDanger.className = 'bt-menu-sep'
  const danger = h.doc.createElement('div')
  danger.className = 'bt-danger'
  menu.appendChild(sepTop)
  menu.appendChild(palette)
  menu.appendChild(nativeUp)
  menu.appendChild(sepDanger)
  menu.appendChild(danger)
  h.doc.body.appendChild(menu)
  h.setTruth({
    kind: 'section',
    sectionId: 's2',
    roster: { sections: [{ id: 's1' }, { id: 's2' }] },
    actions: { reorderSections: async () => {} },
  })

  h.api.seMoveReconcile(menu)
  const row = menu.querySelector('[data-se-sec-move-row]')
  assert.ok(row, 'paired row must render')
  const kids = menu.children
  // The row must live between the native move item and the danger separator:
  // strictly after .bt-menu-colors, strictly before .bt-danger.
  assert.ok(kids.indexOf(row) > kids.indexOf(palette),
    'row must come after .bt-menu-colors')
  assert.ok(kids.indexOf(row) < kids.indexOf(danger),
    'row must come before .bt-danger')
  assert.equal(kids.indexOf(sepDanger), kids.indexOf(row) + 1,
    'row must occupy the slot immediately before the danger separator')
  // Idempotent: a second pass must not move or duplicate the row.
  h.api.seMoveReconcile(menu)
  assert.equal(menu.querySelectorAll('[data-se-sec-move-row]').length, 1)
  assert.equal(menu.children.indexOf(menu.querySelector('[data-se-sec-move-row]')), kids.indexOf(row))
})

test('SEC-MOVE-ROW: click reorders without closing menu, enforces boundary disabled, and moves focus on boundary hit', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  let menuClosed = false
  menu.addEventListener('click', () => { menuClosed = true })
  h.doc.body.appendChild(menu)

  const reorderCalls = []
  let sections = [{ id: 'sec-a' }, { id: 'sec-b' }, { id: 'sec-c' }]
  h.setTruth({
    kind: 'section',
    sectionId: 'sec-b',
    roster: { sections },
    actions: {
      reorderSections: async (ids) => {
        reorderCalls.push(ids)
        sections = ids.map(id => ({ id }))
        h.setTruth({
          kind: 'section',
          sectionId: 'sec-b',
          roster: { sections },
          actions: { reorderSections: async () => {} },
        })
      },
    },
  })

  h.api.seMoveReconcile(menu)
  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  const downBtn = menu.querySelector('[data-se-sec-move="down"]')
  assert.equal(upBtn.disabled, false)
  assert.equal(downBtn.disabled, false)

  upBtn.focus()
  upBtn.click()
  await new Promise(r => setTimeout(r, 0))

  assert.equal(menuClosed, false)
  assert.deepEqual(reorderCalls, [['sec-b', 'sec-a', 'sec-c']])
  assert.equal(upBtn.disabled, true)
  assert.equal(downBtn.disabled, false)
  assert.equal(h.doc.activeElement, downBtn)
})

test('SEC-MOVE-ROW: rapid consecutive clicks serialize steps in order without dropping', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  h.doc.body.appendChild(menu)

  const reorderCalls = []
  const resolvers = []
  let sections = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }]
  const actions = {
    reorderSections: (ids) => {
      reorderCalls.push(ids)
      return new Promise((resolve) => {
        resolvers.push(() => {
          sections = ids.map(id => ({ id }))
          h.setTruth({ kind: 'section', sectionId: 's4', roster: { sections }, actions })
          resolve()
        })
      })
    },
  }
  h.setTruth({ kind: 'section', sectionId: 's4', roster: { sections }, actions })
  h.api.seMoveReconcile(menu)

  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  upBtn.click()
  upBtn.click()
  await new Promise(r => setTimeout(r, 0))
  assert.equal(reorderCalls.length, 1)
  assert.deepEqual(reorderCalls[0], ['s1', 's2', 's4', 's3'])

  resolvers.shift()()
  await new Promise(r => setTimeout(r, 0))
  assert.equal(reorderCalls.length, 2)
  assert.deepEqual(reorderCalls[1], ['s1', 's4', 's2', 's3'])

  resolvers.shift()()
  await new Promise(r => setTimeout(r, 0))
  assert.deepEqual(sections.map(s => s.id), ['s1', 's4', 's2', 's3'])
})

test('SEC-MOVE-ROW: idempotently hides newly mounted native buttons after React rerender', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  const native1 = makeNativeMoveBtn(h.doc, 'Move section up')
  menu.appendChild(native1)
  h.doc.body.appendChild(menu)

  h.setTruth({
    kind: 'section',
    sectionId: 's2',
    roster: { sections: [{ id: 's1' }, { id: 's2' }] },
    actions: { reorderSections: async () => {} },
  })
  h.api.seMoveReconcile(menu)
  assert.equal(native1.hasAttribute('data-se-move-native-hidden'), true)

  const native2 = makeNativeMoveBtn(h.doc, 'Move section down')
  menu.insertBefore(native2, menu.querySelector('[data-se-sec-move-row]'))
  assert.equal(native2.hasAttribute('data-se-move-native-hidden'), false)

  h.api.seMoveReconcile(menu)
  assert.equal(native2.hasAttribute('data-se-move-native-hidden'), true)
  assert.equal(menu.querySelectorAll('[data-se-sec-move-row]').length, 1)
})

test('SEC-MOVE-ROW: occlusion A/B toggles rank badge and updates live position in button titles', async () => {
  const h = await loadSecMoveHarness({ lang: 'zh-CN' })
  const menu = h.doc.createElement('div')
  const list = h.doc.createElement('div')
  list.className = 'bt-list'
  h.doc.body.appendChild(list)
  h.doc.body.appendChild(menu)
  h.setList(list)

  list.rect = { left: 0, right: 200, top: 0, bottom: 600, width: 200, height: 600 }
  menu.rect = { left: 210, right: 390, top: 20, bottom: 220, width: 180, height: 200 }
  h.setTruth({
    kind: 'section',
    sectionId: 's2',
    roster: { sections: [{ id: 's1' }, { id: 's2' }, { id: 's3' }] },
    actions: { reorderSections: async () => {} },
  })

  h.api.seMoveReconcile(menu)
  const rankEl = menu.querySelector('[data-se-sec-move-rank]')
  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  const downBtn = menu.querySelector('[data-se-sec-move="down"]')
  assert.equal(rankEl.hidden, true)
  assert.equal(rankEl.textContent, '')
  assert.equal(upBtn.getAttribute('title'), '上移分组（2/3）')
  assert.equal(downBtn.getAttribute('title'), '下移分组（2/3）')

  menu.rect = { left: 120, right: 300, top: 20, bottom: 220, width: 180, height: 200 }
  h.api.seMoveSync(menu)
  assert.equal(rankEl.hidden, false)
  assert.equal(rankEl.textContent, '2/3')
})

test('SEC-MOVE-ROW: scrolls .bt-list to moved section top with clamping, refreshes jump strip, and re-syncs', async () => {
  const h = await loadSecMoveHarness()
  const list = h.doc.createElement('div')
  list.className = 'bt-list'
  list.rect = { left: 0, right: 200, top: 100, bottom: 400, width: 200, height: 300 }
  list.scrollTop = 50
  list.scrollHeight = 1000
  list.clientHeight = 300

  const sec1 = h.doc.createElement('div')
  sec1.className = 'bt-sec'
  sec1.setAttribute('data-sec-id', 'sec:1')
  sec1.rect = { left: 0, right: 200, top: 140, bottom: 180, width: 200, height: 40 }
  const sec3 = h.doc.createElement('div')
  sec3.className = 'bt-rail-sec-div'
  sec3.setAttribute('data-sec-id', 'sec:3')
  sec3.rect = { left: 0, right: 200, top: 920, bottom: 960, width: 200, height: 40 }
  list.appendChild(sec1)
  list.appendChild(sec3)
  h.doc.body.appendChild(list)
  h.setList(list)

  const menu = h.doc.createElement('div')
  h.doc.body.appendChild(menu)
  let sections = [{ id: 'sec:1' }, { id: 'sec:2' }, { id: 'sec:3' }]
  const actions = {
    reorderSections: async (ids) => {
      sections = ids.map(id => ({ id }))
      h.setTruth({ kind: 'section', sectionId: 'sec:3', roster: { sections }, actions })
    },
  }
  h.setTruth({ kind: 'section', sectionId: 'sec:3', roster: { sections }, actions })
  h.api.seMoveReconcile(menu)

  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  upBtn.click()
  await new Promise(r => setTimeout(r, 0))
  const lateNative = makeNativeMoveBtn(h.doc, '上移分组')
  menu.insertBefore(lateNative, menu.querySelector('[data-se-sec-move-row]'))

  h.flushRaf()
  assert.equal(list.scrollTop, 700)
  assert.equal(h.getJumpRefreshCalls(), 1)
  assert.equal(lateNative.hasAttribute('data-se-move-native-hidden'), true)
})

test('SEC-MOVE-ROW: dispose removes all move rows and restores native move buttons', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  const nativeUp = makeNativeMoveBtn(h.doc, '上移分组')
  const nativeDown = makeNativeMoveBtn(h.doc, '下移分组')
  menu.appendChild(nativeUp)
  menu.appendChild(nativeDown)
  h.doc.body.appendChild(menu)

  h.setTruth({
    kind: 'section',
    sectionId: 's1',
    roster: { sections: [{ id: 's1' }, { id: 's2' }] },
    actions: { reorderSections: async () => {} },
  })
  h.api.seMoveReconcile(menu)
  assert.ok(menu.querySelector('[data-se-sec-move-row]'))
  assert.equal(nativeUp.hasAttribute('data-se-move-native-hidden'), true)

  h.api.seMoveDisposeDom()
  assert.equal(menu.querySelector('[data-se-sec-move-row]'), null)
  assert.equal(nativeUp.hasAttribute('data-se-move-native-hidden'), false)
  assert.equal(nativeDown.hasAttribute('data-se-move-native-hidden'), false)
  assert.equal(nativeUp.parentNode, menu)
  assert.equal(nativeDown.parentNode, menu)
})

test('SEC-MOVE-ROW: 3 rapid clicks while 1st is in-flight coalesce into 1 follow-up request', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  h.doc.body.appendChild(menu)

  const reorderCalls = []
  const resolvers = []
  const sections = [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }]
  const actions = {
    reorderSections: (ids) => {
      reorderCalls.push(ids)
      return new Promise((resolve) => { resolvers.push(resolve) })
    },
  }
  h.setTruth({ kind: 'section', sectionId: 's4', roster: { sections }, actions })
  h.api.seMoveReconcile(menu)

  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  const downBtn = menu.querySelector('[data-se-sec-move="down"]')
  upBtn.click()
  upBtn.click()
  upBtn.click()
  assert.equal(reorderCalls.length, 1)
  assert.deepEqual(reorderCalls[0], ['s1', 's2', 's4', 's3'])
  assert.equal(upBtn.disabled, true)
  assert.equal(downBtn.disabled, false)
  assert.equal(upBtn.getAttribute('title'), '上移分组（1/4）')

  resolvers.shift()()
  await new Promise(r => setTimeout(r, 0))
  assert.equal(reorderCalls.length, 2)
  assert.deepEqual(reorderCalls[1], ['s4', 's1', 's2', 's3'])

  resolvers.shift()()
  await new Promise(r => setTimeout(r, 0))
  assert.equal(reorderCalls.length, 2)
})

test('SEC-MOVE-ROW: running/dirty gate blocks stale Fiber seMoveSync from overwriting button state', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  h.doc.body.appendChild(menu)

  const resolvers = []
  const staleSections = [{ id: 's1' }, { id: 's2' }, { id: 's3' }]
  h.setTruth({
    kind: 'section',
    sectionId: 's2',
    roster: { sections: staleSections },
    actions: { reorderSections: () => new Promise(r => resolvers.push(r)) },
  })
  h.api.seMoveReconcile(menu)

  const upBtn = menu.querySelector('[data-se-sec-move="up"]')
  upBtn.click()
  assert.equal(upBtn.disabled, true)
  assert.equal(upBtn.getAttribute('title'), '上移分组（1/3）')

  const st = h.api.seMoveStateFor(menu)
  assert.equal(st.running, true)
  h.api.seMoveSync(menu, staleSections)
  assert.equal(upBtn.disabled, true)
  assert.equal(upBtn.getAttribute('title'), '上移分组（1/3）')

  resolvers.shift()()
  await new Promise(r => setTimeout(r, 0))
  st.dirty = true
  h.api.seMoveSync(menu, staleSections)
  assert.equal(upBtn.disabled, true)
  assert.equal(upBtn.getAttribute('title'), '上移分组（1/3）')
})

test('SEC-MOVE-ROW: reconcile re-pins displaced row immediately before anchor between colors and danger', async () => {
  const h = await loadSecMoveHarness()
  const menu = h.doc.createElement('div')
  const colors = h.doc.createElement('div')
  colors.className = 'bt-menu-colors'
  const sep = h.doc.createElement('div')
  sep.className = 'bt-menu-sep'
  const danger = h.doc.createElement('div')
  danger.className = 'bt-danger'
  menu.appendChild(colors)
  menu.appendChild(sep)
  menu.appendChild(danger)
  h.doc.body.appendChild(menu)

  h.setTruth({
    kind: 'section',
    sectionId: 's1',
    roster: { sections: [{ id: 's1' }, { id: 's2' }] },
    actions: { reorderSections: async () => {} },
  })
  h.api.seMoveReconcile(menu)
  const row = menu.querySelector('[data-se-sec-move-row]')
  menu.appendChild(row)
  assert.ok(menu.children.indexOf(row) > menu.children.indexOf(danger))

  assert.equal(h.api.seMoveReconcile(menu), 1)
  const order = menu.children.indexOf(row)
  assert.equal(order, menu.children.indexOf(sep) - 1)
  assert.ok(menu.children.indexOf(colors) < order)
  assert.ok(order < menu.children.indexOf(danger))
})

async function loadScrollJumpHarness(options = {}) {
  const source = await readFile(clientUrl, 'utf8')
  const sjStart = source.indexOf('// >>> SCROLL-JUMP')
  assert.notEqual(sjStart, -1, 'SCROLL-JUMP start marker must exist')
  const sjEnd = source.indexOf('// <<< SCROLL-JUMP', sjStart)
  assert.notEqual(sjEnd, -1, 'SCROLL-JUMP end marker must exist')
  const sjCore = source.slice(sjStart + '// >>> SCROLL-JUMP'.length, sjEnd)

  const cssStart = source.indexOf('/* ---- scroll-jump v5')
  assert.notEqual(cssStart, -1, 'scroll-jump css block must exist')
  const cssEnd = source.indexOf('/* 【收件箱搬进弹出组', cssStart)
  assert.notEqual(cssEnd, -1, 'scroll-jump css end must exist')
  const cssCore = source.slice(cssStart, cssEnd)

  class SjEl {
    constructor(tagName, doc) {
      this.tagName = String(tagName || 'div').toUpperCase()
      this.nodeType = 1
      this.ownerDocument = doc
      this.attributes = new Map()
      this.children = []
      this.parentNode = null
      this.listeners = new Map()
      this.style = {}
      this.hidden = false
      this.rect = { left: 0, right: 88, top: 0, bottom: 148, width: 88, height: 148 }
      this.scrollTop = 0
      this.scrollHeight = 1000
      this.clientHeight = 500
      this.classList = {
        contains: (name) => String(this.getAttribute('class') || '').split(/\s+/).includes(name),
      }
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === this.ownerDocument.body) return true
        cur = cur.parentNode
      }
      return false
    }
    set className(v) { this.setAttribute('class', v) }
    get className() { return this.getAttribute('class') || '' }
    setAttribute(k, v) { this.attributes.set(String(k), String(v)) }
    getAttribute(k) { return this.attributes.has(String(k)) ? this.attributes.get(String(k)) : null }
    hasAttribute(k) { return this.attributes.has(String(k)) }
    closest(sel) {
      const cls = String(sel).replace(/^\./, '')
      let cur = this
      while (cur) {
        if (cur.classList && cur.classList.contains(cls)) return cur
        cur = cur.parentNode
      }
      return null
    }
    removeAttribute(k) { this.attributes.delete(String(k)) }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.push(child)
      return child
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) {
        this.children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      list.push(fn)
      this.listeners.set(type, list)
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      const idx = list.indexOf(fn)
      if (idx >= 0) list.splice(idx, 1)
    }
    dispatchEvent(evt) {
      const list = this.listeners.get(evt.type) || []
      for (const fn of list.slice()) fn.call(this, evt)
    }
    getBoundingClientRect() { return this.rect }
    scrollTo({ top }) { this.scrollTop = top }
    _matchesSimple(sel) {
      const s = sel.trim()
      if (s === '.bt-leftcol > .bt-side') return this.classList.contains('bt-side') && this.parentNode && this.parentNode.classList.contains('bt-leftcol')
      if (s === '.bt-side') return this.classList.contains('bt-side')
      if (s === '.bt-leftcol-foot') return this.classList.contains('bt-leftcol-foot')
      if (s === 'body > [data-se-scroll-jump-layer]') return this.hasAttribute('data-se-scroll-jump-layer') && this.parentNode === this.ownerDocument.body
      if (s === '[data-se-scroll-jump-layer]') return this.hasAttribute('data-se-scroll-jump-layer')
      if (s === '.bt-rail-sec-div[data-sec-id]') return this.classList.contains('bt-rail-sec-div') && this.hasAttribute('data-sec-id')
      if (s === '.bt-rail-sec[data-sec-id]') return this.classList.contains('bt-rail-sec') && this.hasAttribute('data-sec-id')
      if (s === '.bt-sec[data-sec-id]') return this.classList.contains('bt-sec') && this.hasAttribute('data-sec-id')
      if (s === '[data-se-ung-head]') return this.hasAttribute('data-se-ung-head')
      if (s === '.bt-sec-ungrouped') return this.classList.contains('bt-sec-ungrouped')
      if (s === 'path[data-se-sj-outline]') return this.tagName === 'PATH' && this.hasAttribute('data-se-sj-outline')
      if (s === 'svg') return this.tagName === 'SVG'
      return false
    }
    querySelectorAll(selector) {
      const parts = selector.split(',')
      const out = []
      const walk = (node) => {
        for (const c of node.children) {
          if (parts.some(p => c._matchesSimple(p))) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null
    }
  }

  const doc = {
    body: null,
    createElement(tag) { return new SjEl(tag, doc) },
    createElementNS(_ns, tag) { return new SjEl(tag, doc) },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel) },
    querySelector(sel) { return doc.body.querySelector(sel) },
  }
  doc.body = new SjEl('body', doc)

  const win = {
    listeners: new Map(),
    addEventListener(t, fn) {
      const list = this.listeners.get(t) || []
      list.push(fn)
      this.listeners.set(t, list)
    },
    removeEventListener(t, fn) {
      const list = this.listeners.get(t) || []
      const idx = list.indexOf(fn)
      if (idx >= 0) list.splice(idx, 1)
    },
    getComputedStyle(el) {
      return { flexDirection: el.classList.contains('bt-leftcol-foot-rail') ? 'column' : 'row' }
    },
    matchMedia() { return { matches: Boolean(options.reducedMotion) } },
  }

  let nextTimerId = 1
  const timers = new Map()
  const clearedTimers = []
  const fakeSetTimeout = (fn, ms) => {
    const id = nextTimerId++
    timers.set(id, { fn, ms })
    return id
  }
  const fakeClearTimeout = (id) => {
    if (timers.has(id)) {
      timers.delete(id)
      clearedTimers.push(id)
    }
  }

  const apiObj = new Function(
    'document',
    'window',
    'FIBRE',
    'SE_UNG_HEAD_ATTR',
    'SE_SPRING_MS',
    'SE_SPRING_EASE',
    'setTimeout',
    'clearTimeout',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    `${sjCore}
    return {
      SE_SJ_TRIANGLE_SIZE,
      SE_SJ_ACTIVE_ATTR,
      SE_SJ_ACTIVE_MS,
      seScrollJumpIcon,
      syncScrollJump,
      seScrollJumpRefresh,
      seScrollJumpOnScroll,
      seScrollJumpDispose,
    }`,
  )(
    doc,
    win,
    'test-fibre',
    'data-se-ung-head',
    320,
    'cubic-bezier(0.34,1.56,0.64,1)',
    fakeSetTimeout,
    fakeClearTimeout,
    (fn) => { fn(); return 1 },
    () => {},
  )

  return {
    doc,
    win,
    SjEl,
    api: apiObj,
    cssCore,
    timers,
    clearedTimers,
    runTimers() {
      for (const [id, entry] of [...timers.entries()]) {
        timers.delete(id)
        entry.fn()
      }
    },
  }
}

function setupScrollJumpDom(h, opts = {}) {
  const leftcol = h.doc.createElement('div')
  leftcol.className = 'bt-leftcol'
  const side = h.doc.createElement('div')
  side.className = 'bt-side bt-rail'
  const list = h.doc.createElement('div')
  list.className = 'bt-list'
  list.rect = { left: 0, right: 88, top: 40, bottom: 600, width: 88, height: 560 }
  list.scrollHeight = opts.scrollHeight ?? 1200
  list.clientHeight = opts.clientHeight ?? 560
  list.scrollTop = opts.scrollTop ?? 0
  for (const [id, top] of (opts.sections || [['s1', 40], ['s2', 400], ['s3', 800]])) {
    const sec = h.doc.createElement('div')
    sec.className = 'bt-rail-sec-div'
    sec.setAttribute('data-sec-id', id)
    sec.rect = { left: 0, right: 88, top, bottom: top + 30, width: 88, height: 30 }
    list.appendChild(sec)
  }
  const foot = h.doc.createElement('div')
  foot.className = 'bt-leftcol-foot bt-leftcol-foot-rail'
  foot.rect = { left: 26, right: 62, top: 600, bottom: 748, width: 36, height: 148 }
  side.appendChild(list)
  side.appendChild(foot)
  leftcol.appendChild(side)
  h.doc.body.appendChild(leftcol)
  return { side, list, foot }
}

test('scroll-jump A1: 24x24 viewBox, rounded arc outline, round caps, and CSS-driven color', async () => {
  const h = await loadScrollJumpHarness()
  assert.equal(h.api.SE_SJ_TRIANGLE_SIZE, 24)
  for (const which of ['top', 'bottom', 'prev', 'next']) {
    const svg = h.api.seScrollJumpIcon(which)
    assert.equal(svg.getAttribute('viewBox'), '0 0 24 24')
    assert.equal(svg.getAttribute('width'), '24')
    assert.equal(svg.getAttribute('height'), '24')
    const outline = svg.querySelector('path[data-se-sj-outline]')
    assert.ok(outline)
    const d = outline.getAttribute('d')
    assert.match(d, /\bA7 7\b/, `${which} outline must use 7px arc`)
    assert.equal(outline.getAttribute('stroke-linecap'), 'round')
    assert.equal(outline.getAttribute('stroke-linejoin'), 'round')
    assert.notEqual(outline.getAttribute('stroke-linejoin'), 'miter')
    assert.equal(outline.getAttribute('stroke'), null)
    assert.equal(outline.getAttribute('stroke-width'), null)
  }
})

test('scroll-jump A1: idle state stays visible with --bt-line-2 1.5px and dark opacity 0.95', async () => {
  const h = await loadScrollJumpHarness()
  assert.match(h.cssCore, /opacity:\.85/)
  assert.match(h.cssCore, /body\[data-ds-dark-theme\][^}]*opacity:\.95/)
  assert.match(h.cssCore, /path\[data-se-sj-outline\][\s\S]*?stroke:var\(--bt-line-2,currentColor\);stroke-width:1\.5/)
  assert.doesNotMatch(h.cssCore, /bt-border|bt-surface/)
  assert.doesNotMatch(h.cssCore, /stroke-width:3\.5/)
  assert.match(h.cssCore, /backdrop-filter:blur\(6px\)/)
})

test('scroll-jump A1: scroll activates data-se-sj-active and clears after 1500ms timeout', async () => {
  const h = await loadScrollJumpHarness()
  setupScrollJumpDom(h, { scrollTop: 200 })
  h.api.syncScrollJump()
  const layer = h.doc.querySelector('body > [data-se-scroll-jump-layer]')
  assert.ok(layer)
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), false)

  h.api.seScrollJumpOnScroll()
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), true)
  assert.equal(h.timers.size, 1)
  assert.equal([...h.timers.values()][0].ms, 1500)

  h.runTimers()
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), false)
})

test('scroll-jump A1: pointerenter sets active and pointerleave clears active when not scrolling', async () => {
  const h = await loadScrollJumpHarness()
  setupScrollJumpDom(h, { scrollTop: 200 })
  h.api.syncScrollJump()
  const layer = h.doc.querySelector('body > [data-se-scroll-jump-layer]')
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), false)

  layer.dispatchEvent({ type: 'pointerenter' })
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), true)

  layer.dispatchEvent({ type: 'pointerleave' })
  assert.equal(layer.hasAttribute(h.api.SE_SJ_ACTIVE_ATTR), false)
})

test('scroll-jump A1: preserves four-state visibility and data-se-sj-name / aria-label / title contracts', async () => {
  const h = await loadScrollJumpHarness()
  const { list } = setupScrollJumpDom(h, { scrollHeight: 500, clientHeight: 560, scrollTop: 0 })
  h.api.syncScrollJump()
  const layer = h.doc.querySelector('body > [data-se-scroll-jump-layer]')
  const byAttr = Object.fromEntries(layer.children.map(b => [b.getAttribute('data-se-scroll-jump'), b]))

  assert.equal(byAttr.top.getAttribute('data-se-sj-name'), 'scroll-bt-list-top')
  assert.equal(byAttr.top.getAttribute('aria-label'), 'scroll-bt-list-top')
  assert.equal(byAttr.top.getAttribute('title'), '滚动到 bt-list 顶部')
  assert.equal(byAttr.bottom.getAttribute('data-se-sj-name'), 'scroll-bt-list-bottom')
  assert.equal(byAttr.prev.getAttribute('data-se-sj-name'), 'scroll-previous-group')
  assert.equal(byAttr.next.getAttribute('data-se-sj-name'), 'scroll-next-group')

  assert.deepEqual(
    [byAttr.top.hidden, byAttr.bottom.hidden, byAttr.prev.hidden, byAttr.next.hidden],
    [true, true, true, true],
  )

  list.scrollHeight = 1200
  list.scrollTop = 0
  h.api.seScrollJumpRefresh()
  assert.deepEqual(
    [byAttr.top.hidden, byAttr.bottom.hidden, byAttr.prev.hidden, byAttr.next.hidden],
    [true, false, true, false],
  )

  list.scrollTop = 640
  for (const sec of list.querySelectorAll('.bt-rail-sec-div[data-sec-id]')) {
    sec.rect = { ...sec.rect, top: sec.rect.top - 640, bottom: sec.rect.bottom - 640 }
  }
  h.api.seScrollJumpRefresh()
  assert.deepEqual(
    [byAttr.top.hidden, byAttr.bottom.hidden, byAttr.prev.hidden, byAttr.next.hidden],
    [false, true, false, true],
  )
})

test('scroll-jump A1: rail layer bottom reaches the leftcol outer bottom edge', async () => {
  const h = await loadScrollJumpHarness()
  const leftcol = h.doc.createElement('div')
  leftcol.className = 'bt-leftcol'
  const side = h.doc.createElement('div')
  side.className = 'bt-side bt-rail'
  const list = h.doc.createElement('div')
  list.className = 'bt-list'
  const foot = h.doc.createElement('div')
  foot.className = 'bt-leftcol-foot bt-leftcol-foot-rail'
  side.appendChild(list)
  side.appendChild(foot)
  leftcol.appendChild(side)
  h.doc.body.appendChild(leftcol)

  // 真实几何（宿主 rail 态）：foot.bottom = 858；黑隙 = leftcol 底部 padding
  // max(24px, safe-area)（866→890 的 24px 在 side 之外）；border 仅 0.5px。
  foot.rect = { top: 834, bottom: 858, height: 24, left: 26, right: 62, width: 36 }
  side.rect = { top: 0, bottom: 866, height: 866, left: 0, right: 88, width: 88 }
  leftcol.rect = { top: 0, bottom: 890, height: 890, left: 0, right: 88, width: 88 }
  h.win.getComputedStyle = (el) => ({ borderBottomWidth: '0.5px' })

  h.api.syncScrollJump()
  const layer = h.doc.querySelector('[data-se-scroll-jump-layer]')
  assert.ok(layer, 'layer must exist')
  // 层底必须贴到 leftcol 视觉内底（890 − 0.5 border = 889.5 → round 890 处层底）
  const topV = parseInt(layer.style.top, 10)
  const botV = topV + parseInt(layer.style.height, 10)
  assert.ok(botV >= 889, 'layer bottom must reach the leftcol bottom (>=889), got ' + botV)
  assert.ok(parseInt(layer.style.height, 10) > 24, 'layer must grow over the padded gap')

  // 无黑隙退化：leftcol.bottom === foot.bottom → 几何回到 foot 矩形
  leftcol.rect = { top: 0, bottom: 858, height: 858, left: 0, right: 88, width: 88 }
  h.api.syncScrollJump()
  const top2 = parseInt(layer.style.top, 10)
  assert.equal(top2 + parseInt(layer.style.height, 10), 858,
    'without a bottom gap the geometry stays the foot rect')
})

test('scroll-jump A1: boundary scroll bursts hide at first frame with zero animate calls', async () => {
  const h = await loadScrollJumpHarness()
  const { list } = setupScrollJumpDom(h, { scrollTop: 200 })
  h.api.syncScrollJump()
  const layer = h.doc.querySelector('body > [data-se-scroll-jump-layer]')
  assert.ok(layer)
  const findBtn = (which) => {
    for (const b of layer.children) {
      if (b.getAttribute && b.getAttribute('data-se-scroll-jump') === which) return b
    }
    return null
  }
  const topBtn = findBtn('top')
  const prevBtn = findBtn('prev')
  assert.ok(topBtn && prevBtn, 'boundary buttons must exist in the layer')

  // 记录 animate 调用：显隐路径必须零调用（点击回弹不在此路径）
  let animateCalls = 0
  topBtn.animate = () => { animateCalls += 1; return { cancel() {}, onfinish: null } }
  prevBtn.animate = () => { animateCalls += 1; return { cancel() {}, onfinish: null } }

  // 滚到顶：top/prev 应在【首帧】即 hidden=true（不再等 320ms onfinish）
  list.scrollTop = 0
  for (let i = 0; i < 10; i++) h.api.seScrollJumpOnScroll()
  assert.equal(topBtn.hidden, true, 'top must be hidden at the first boundary frame')
  assert.equal(prevBtn.hidden, true, 'prev must be hidden at the first boundary frame')
  assert.equal(animateCalls, 0, 'visibility path must never call animate')

  // 连续 10 次边界 scroll：状态不翻转（幂等收敛，无频闪）
  for (let i = 0; i < 10; i++) {
    h.api.seScrollJumpOnScroll()
    assert.equal(topBtn.hidden, true, 'top stays hidden across burst, call ' + i)
    assert.equal(prevBtn.hidden, true, 'prev stays hidden across burst, call ' + i)
  }

  // 离开边界回到中间：首帧恢复可见
  list.scrollTop = 200
  h.api.seScrollJumpOnScroll()
  assert.equal(topBtn.hidden, false, 'top becomes visible again off the boundary')
  assert.equal(animateCalls, 0, 'still zero animate calls on re-entry')
})

test('scroll-jump A1: dispose clears pending active timer and removes layer cleanly', async () => {
  const h = await loadScrollJumpHarness()
  setupScrollJumpDom(h, { scrollTop: 200 })
  h.api.syncScrollJump()
  h.api.seScrollJumpOnScroll()
  assert.equal(h.timers.size, 1)

  h.api.seScrollJumpDispose()
  assert.equal(h.timers.size, 0)
  assert.equal(h.clearedTimers.length, 1)
  assert.equal(h.doc.querySelector('[data-se-scroll-jump-layer]'), null)
})

async function lensApi() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> LENS-CORE'
  const endMarker = '// <<< LENS-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'LENS-CORE start marker must exist')
  assert.notEqual(end, -1, 'LENS-CORE end marker must exist')
  const core = source.slice(start, end)
  return new Function(
    `${core}\nreturn { seLensNormalizeList, seLensSaveSnapshot, seLensRename, seLensDelete, seLensNext, seLensApplyAtomic }`
  )()
}

test('workspace-lens: CRUD save/rename/delete/next preserves snapshot shape', async () => {
  const lens = await lensApi()
  const r1 = lens.seLensSaveSnapshot([], 'Deep Focus', {
    hiddenSections: ['sec-a', 'sec-a', 'sec-b'],
    focusFloatGroups: ['room-1'],
    defaultRoomId: 'room-1',
  })
  assert.equal(r1.ok, true)
  assert.deepEqual(r1.list, [{
    name: 'Deep Focus',
    hiddenSections: ['sec-a', 'sec-b'],
    focusFloatGroups: ['room-1'],
    defaultRoomId: 'room-1',
  }])

  const r2 = lens.seLensSaveSnapshot(r1.list, 'Ops', {
    hiddenSections: [],
    focusFloatGroups: ['room-2'],
  })
  assert.equal(r2.ok, true)
  assert.equal(r2.list.length, 2)

  // Cycle next from Deep Focus -> Ops -> Deep Focus
  assert.equal(lens.seLensNext(r2.list, 'Deep Focus').name, 'Ops')
  assert.equal(lens.seLensNext(r2.list, 'Ops').name, 'Deep Focus')

  // Rename active workspace
  const ren = lens.seLensRename(r2.list, 'Deep Focus', 'Focus Mode', 'Deep Focus')
  assert.equal(ren.ok, true)
  assert.equal(ren.activeName, 'Focus Mode')
  assert.equal(ren.list[0].name, 'Focus Mode')

  // Reject duplicate rename
  const dup = lens.seLensRename(ren.list, 'Ops', 'Focus Mode', 'Focus Mode')
  assert.equal(dup.ok, false)
  assert.equal(dup.reason, 'duplicate-name')

  // Delete active workspace clears activeName
  const del = lens.seLensDelete(ren.list, 'Focus Mode', 'Focus Mode')
  assert.equal(del.ok, true)
  assert.equal(del.activeName, '')
  assert.equal(del.list.length, 1)
})

test('workspace-lens: atomic apply updates both hiddenSections and focusFloatGroups and rolls back on failure', async () => {
  const lens = await lensApi()
  const list = [{
    name: 'Dev',
    hiddenSections: ['sec-1'],
    focusFloatGroups: ['room-9'],
    defaultRoomId: 'room-9',
  }]

  // 1) Happy path: single atomic write + openRoom
  let state = { hiddenSections: ['sec-0'], focusFloatGroups: ['room-0'], activeName: 'Init' }
  let writes = 0
  let opened = null
  const okRes = lens.seLensApplyAtomic({
    list,
    targetName: 'Dev',
    readCurrent: () => ({ ...state }),
    writeAtomic: (next) => {
      writes++
      state = { ...next }
      return true
    },
    openRoom: (rid) => { opened = rid },
  })
  assert.equal(okRes.ok, true)
  assert.equal(writes, 1)
  assert.deepEqual(state, { hiddenSections: ['sec-1'], focusFloatGroups: ['room-9'], activeName: 'Dev' })
  assert.equal(opened, 'room-9')

  // 2) Failure path: write throws on target -> must roll back to previous state and not openRoom
  let failOpened = null
  let attempts = 0
  const failRes = lens.seLensApplyAtomic({
    list,
    targetName: 'Dev',
    readCurrent: () => ({ hiddenSections: ['sec-0'], focusFloatGroups: ['room-0'], activeName: 'Init' }),
    writeAtomic: (next) => {
      attempts++
      if (attempts === 1) throw new Error('disk full')
      state = { ...next }
      return true
    },
    openRoom: (rid) => { failOpened = rid },
  })
  assert.equal(failRes.ok, false)
  assert.equal(failRes.reason, 'write-failed')
  assert.equal(failRes.rolledBack, true)
  assert.deepEqual(state, { hiddenSections: ['sec-0'], focusFloatGroups: ['room-0'], activeName: 'Init' })
  assert.equal(failOpened, null)
})

test('workspace-lens: backend normalizeSettings validates workspace-lenses and rejects malformed entries', async () => {
  const { normalizeSettings } = await import('../lib/components/sidebar-enhance/index.js')
  const valid = normalizeSettings({
    'workspace-lens-active': 'Focus',
    'workspace-lenses': [
      { name: 'Focus', hiddenSections: ['sec-1'], focusFloatGroups: ['room-1'], defaultRoomId: 'room-1' },
    ],
  })
  assert.deepEqual(valid, {
    'workspace-lens-active': 'Focus',
    'workspace-lenses': [
      { name: 'Focus', hiddenSections: ['sec-1'], focusFloatGroups: ['room-1'], defaultRoomId: 'room-1' },
    ],
  })
  const invalid = normalizeSettings({
    'workspace-lenses': [{ name: '', hiddenSections: [], focusFloatGroups: [] }],
  })
  assert.equal(invalid, null)
})

test('workspace-lens: settings CAS route persists presets and server adopt notifies settings UI', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'dsbot-lens-sync-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const dataPath = join(directory, 'section-colors.json')
  const settingsPath = join(directory, 'settings.json')
  const registrations = []
  const ctx = {
    effect(effect) { return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  apply(ctx, { dataPath, settingsPath })
  const handler = registrations[1].fetch
  const settingsUrl = 'http://dsbot.test/api/dsbot-sidebar-enhance/settings'
  const put = (body) => handler(new Request(settingsUrl, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
    body: JSON.stringify(body),
  }))

  const saved = await put({
    rev: 0,
    settings: {
      'workspace-lenses': [
        { name: 'Focus', hiddenSections: ['sec-1'], focusFloatGroups: ['room-1'], defaultRoomId: 'room-1' },
      ],
      'workspace-lens-active': 'Focus',
    },
  })
  assert.equal(saved.status, 200)
  const fetched = await (await handler(new Request(settingsUrl))).json()
  assert.equal(fetched.rev, 1)
  assert.equal(fetched.settings['workspace-lens-active'], 'Focus')
  assert.equal(fetched.settings['workspace-lenses'].length, 1)

  // Client settings-sync: empty active lens stays stable and seSettingReReadAll notifies Settings UI.
  const syncSrc = await readFile(new URL('../src/client/sidebar-enhance/71-settings-sync.js', import.meta.url), 'utf8')
  const store = new Map([['dsh-sidebar-enhance:workspace-lens-active', '']])
  let lensNotified = 0
  let lensSynced = 0
  const env = new Function('window', 'setTimeout', 'syncWorkspaceLens', 'seLensNotifyChange', `${syncSrc}
    return { seSettingParseLocal, seSettingServerAdopt, seSettingReReadAll }
  `)(
    {
      localStorage: {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)) },
      },
      dispatchEvent: () => {},
    },
    () => {},
    () => { lensSynced++ },
    () => { lensNotified++ },
  )
  assert.equal(env.seSettingParseLocal('dsh-sidebar-enhance:workspace-lens-active'), '')
  assert.equal(env.seSettingServerAdopt({ 'workspace-lens-active': '' }), false)
  env.seSettingReReadAll()
  assert.equal(lensSynced, 1)
  assert.equal(lensNotified, 1)
})

async function curtainCoreApi() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> CURTAIN-CORE'
  const endMarker = '// <<< CURTAIN-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'CURTAIN-CORE start marker must exist')
  assert.notEqual(end, -1, 'CURTAIN-CORE end marker must exist')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start, end)
  return {
    core,
    ...new Function(`${core}
      return {
        seCurtainPlan,
        seCurtainIsReceiptToken,
        seCurtainDividerText,
        seCurtainIsApprovalPauseText,
      }
    `)(),
  }
}

async function loadCurtainDomHarness(options = {}) {
  const source = await readFile(clientUrl, 'utf8')
  const coreStart = source.indexOf('// >>> CURTAIN-CORE')
  const coreEnd = source.indexOf('// <<< CURTAIN-CORE')
  const domStart = source.indexOf('// >>> CURTAIN-DOM')
  const domEnd = source.indexOf('// <<< CURTAIN-DOM')
  assert.notEqual(coreStart, -1, 'CURTAIN-CORE start marker must exist')
  assert.notEqual(coreEnd, -1, 'CURTAIN-CORE end marker must exist')
  assert.notEqual(domStart, -1, 'CURTAIN-DOM start marker must exist')
  assert.notEqual(domEnd, -1, 'CURTAIN-DOM end marker must exist')
  const core = source.slice(coreStart, coreEnd)
  const domCode = source.slice(domStart, domEnd)

  class CurtainEl {
    constructor(tagName, ownerDoc) {
      this.tagName = String(tagName || 'div').toUpperCase()
      this.nodeType = 1
      this.ownerDocument = ownerDoc
      this.attributes = new Map()
      this.children = []
      this.parentNode = null
      this.listeners = new Map()
      this._text = ''
      this.type = ''
      this.style = {}
      this.classList = {
        contains: name => String(this.getAttribute('class') || '').split(/\s+/).filter(Boolean).includes(name),
        add: (...names) => {
          const set = new Set(String(this.getAttribute('class') || '').split(/\s+/).filter(Boolean))
          for (const n of names) if (n) set.add(n)
          this.setAttribute('class', [...set].join(' '))
        },
        remove: (...names) => {
          const set = new Set(String(this.getAttribute('class') || '').split(/\s+/).filter(Boolean))
          for (const n of names) set.delete(n)
          this.setAttribute('class', [...set].join(' '))
        },
      }
    }
    get parentElement() { return this.parentNode }
    get textContent() {
      if (this.children.length === 0) return this._text
      return this._text + this.children.map(c => c.textContent).join('')
    }
    set textContent(v) {
      this.children.forEach(c => { c.parentNode = null })
      this.children = []
      this._text = v == null ? '' : String(v)
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === this.ownerDocument.body) return true
        cur = cur.parentNode
      }
      return false
    }
    get nextSibling() {
      if (!this.parentNode) return null
      const idx = this.parentNode.children.indexOf(this)
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null
    }
    get nextElementSibling() { return this.nextSibling }
    get previousElementSibling() {
      if (!this.parentNode) return null
      const idx = this.parentNode.children.indexOf(this)
      return idx > 0 ? this.parentNode.children[idx - 1] : null
    }
    set className(v) { this.setAttribute('class', v) }
    get className() { return this.getAttribute('class') || '' }
    setAttribute(k, v) { this.attributes.set(String(k), String(v)) }
    getAttribute(k) { return this.attributes.has(String(k)) ? this.attributes.get(String(k)) : null }
    hasAttribute(k) { return this.attributes.has(String(k)) }
    removeAttribute(k) { this.attributes.delete(String(k)) }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.push(child)
      return child
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child)
      const idx = this.children.indexOf(ref)
      if (idx === -1) return this.appendChild(child)
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.splice(idx, 0, child)
      return child
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) {
        this.children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this)
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      list.push(fn)
      this.listeners.set(type, list)
    }
    click() {
      const ev = {
        type: 'click',
        target: this,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true },
        stopPropagation() {},
      }
      for (const fn of this.listeners.get('click') || []) fn.call(this, ev)
    }
    _matchesSimple(part) {
      let s = part.trim()
      if (!s) return false
      // Support :not(...) suffixes
      const notMatches = []
      s = s.replace(/:not\(([^)]+)\)/g, (_, inner) => {
        notMatches.push(inner)
        return ''
      })
      for (const neg of notMatches) {
        if (this._matchesSimple(neg)) return false
      }
      const tagM = s.match(/^[a-zA-Z][a-zA-Z0-9-]*/)
      if (tagM) {
        if (this.tagName !== tagM[0].toUpperCase()) return false
        s = s.slice(tagM[0].length)
      }
      const attrRe = /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g
      let m
      while ((m = attrRe.exec(s)) !== null) {
        const key = m[1].trim()
        const expected = m[2] ?? m[3] ?? m[4]
        if (expected === undefined) {
          if (!this.hasAttribute(key)) return false
        } else if (this.getAttribute(key) !== expected) {
          return false
        }
      }
      s = s.replace(attrRe, '')
      const clsRe = /\.([A-Za-z0-9_-]+)/g
      while ((m = clsRe.exec(s)) !== null) {
        if (!this.classList.contains(m[1])) return false
      }
      return true
    }
    _matchesCompound(sel) {
      const tokens = sel.trim().split(/\s+/)
      if (!this._matchesSimple(tokens[tokens.length - 1])) return false
      let cur = this.parentNode
      for (let i = tokens.length - 2; i >= 0; i--) {
        if (tokens[i] === '>') {
          const parentTok = tokens[--i]
          if (!cur || !cur._matchesSimple(parentTok)) return false
          cur = cur.parentNode
          continue
        }
        let found = false
        while (cur) {
          if (cur._matchesSimple(tokens[i])) { found = true; cur = cur.parentNode; break }
          cur = cur.parentNode
        }
        if (!found) return false
      }
      return true
    }
    matches(selector) {
      return String(selector).split(',').some(part => this._matchesCompound(part))
    }
    closest(selector) {
      let cur = this
      while (cur) {
        if (cur.matches(selector)) return cur
        cur = cur.parentNode
      }
      return null
    }
    querySelectorAll(selector) {
      const out = []
      const walk = node => {
        for (const c of node.children) {
          if (c.matches(selector)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null
    }
  }

  const doc = {
    documentElement: { lang: options.lang ?? 'zh-CN' },
    body: null,
    createElement(tag) { return new CurtainEl(tag, doc) },
    createElementNS(_ns, tag) { return new CurtainEl(tag, doc) },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel) },
    querySelector(sel) { return doc.body.querySelector(sel) },
  }
  doc.body = new CurtainEl('body', doc)
  if (options.isGroupRoom !== false) doc.body.setAttribute('data-bt-room', '')

  const storageMap = new Map(Object.entries(options.storage || {}))
  const localStorageMock = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)) },
  }
  const pushed = []
  const events = []
  const winMock = {
    localStorage: localStorageMock,
    dispatchEvent(ev) { events.push(ev) },
  }
  let liveCount = 1
  const fibre = {}

  const apiObj = new Function(
    'document',
    'window',
    'localStorage',
    'CustomEvent',
    'FIBRE',
    'liveFibres',
    'seSettingPush',
    'seHostStatusSource',
    'SE_CURTAIN_HIDDEN_ATTR',
    'SE_CURTAIN_EMPTY_ATTR',
    'SE_CURTAIN_UNCHAIN_ATTR',
    'SE_CURTAIN_DIVIDER_ATTR',
    'SE_CURTAIN_TOGGLE_ATTR',
    `${core}\n${domCode}
    return {
      SE_CURTAIN_ENABLED_KEY,
      SE_CURTAIN_EVENT,
      seCurtainPlan,
      seCurtainReadEnabled,
      seCurtainWriteEnabled,
      seCurtainInspectElement,
      seCurtainCollectItems,
      syncCollapseCurtain,
      seCurtainDispose,
    }`,
  )(
    doc,
    winMock,
    localStorageMock,
    function CustomEvent(type, init) { this.type = type; this.detail = init?.detail },
    fibre,
    () => liveCount,
    (k, v) => pushed.push([k, v]),
    options.hostStatusSource || null,
    'data-se-curtain-hidden',
    'data-se-curtain-empty',
    'data-se-curtain-unchain',
    'data-se-curtain-divider',
    'data-se-curtain-toggle',
  )

  return {
    doc,
    storageMap,
    pushed,
    events,
    api: apiObj,
    setLiveFibres(n) { liveCount = n },
  }
}

test('collapse-curtain: CURTAIN-CORE enforces turn boundaries and keeps every turn final bot reply', async () => {
  const c = await curtainCoreApi()
  const items = [
    { id: 'u1', role: 'user' },
    { id: 'b1', role: 'bot' },
    { id: 'e1', role: 'event', isIntermediateEvent: true },
    { id: 'b2', role: 'bot' },
    { id: 'b3', role: 'bot' }, // Turn 1 final bot reply
    { id: 'u2', role: 'user' },
    { id: 'b4', role: 'bot' },
    { id: 'b5', role: 'bot' }, // Turn 2 final bot reply
    { id: 'u3', role: 'user' },
    { id: 'b6', role: 'bot' }, // Turn 3 single bot reply (nothing to fold)
  ]
  const plan = c.seCurtainPlan(items, { enabled: true, isGroupRoom: true })
  assert.equal(plan.spans.length, 2)
  assert.deepEqual(plan.spans[0].itemIds, ['b1', 'e1', 'b2'])
  assert.equal(plan.spans[0].messageCount, 3)
  assert.deepEqual(plan.spans[1].itemIds, ['b4'])
  assert.equal(plan.spans[1].messageCount, 1)
  const hiddenIds = plan.decisions.filter(d => d.hidden).map(d => d.id)
  assert.deepEqual(hiddenIds, ['b1', 'e1', 'b2', 'b4'])
  for (const keptId of ['u1', 'b3', 'u2', 'b5', 'u3', 'b6']) {
    const dec = plan.decisions.find(d => d.id === keptId)
    assert.equal(dec.hidden, false, `${keptId} must stay visible`)
  }
  assert.equal(plan.decisions.find(d => d.id === 'b3').reason, 'turn-final-bot')
  assert.equal(plan.decisions.find(d => d.id === 'b5').reason, 'turn-final-bot')

  // Disabled or non-group room folds nothing
  assert.equal(c.seCurtainPlan(items, { enabled: false, isGroupRoom: true }).spans.length, 0)
  assert.equal(c.seCurtainPlan(items, { enabled: true, isGroupRoom: false }).spans.length, 0)
})

test('collapse-curtain: hard-keep anchors (user, media, file/receipt, ask/approval, error) are never folded', async () => {
  const c = await curtainCoreApi()
  const items = [
    { id: 'u1', role: 'user' },
    { id: 'b1', role: 'bot' },
    { id: 'b-img', role: 'bot', hasMedia: true },
    { id: 'b2', role: 'bot' },
    { id: 'b-file', role: 'bot', hasFileOrReceipt: true },
    { id: 'e1', role: 'event', isIntermediateEvent: true },
    { id: 'b-ask', role: 'bot', hasAskOrApproval: true },
    { id: 'b3', role: 'bot' },
    { id: 'e-err', role: 'event', isError: true },
    { id: 'b4', role: 'bot' },
    { id: 'b-final', role: 'bot' },
  ]
  const plan = c.seCurtainPlan(items, { enabled: true, isGroupRoom: true })
  const hiddenIds = plan.decisions.filter(d => d.hidden).map(d => d.id)
  assert.deepEqual(hiddenIds, ['b1', 'b2', 'e1', 'b3', 'b4'])
  for (const anchor of ['u1', 'b-img', 'b-file', 'b-ask', 'e-err', 'b-final']) {
    const dec = plan.decisions.find(d => d.id === anchor)
    assert.equal(dec.hidden, false, `anchor ${anchor} must never be folded`)
  }
  assert.equal(plan.spans.length, 5)

  // Receipt token check is deterministic (structured artifact filename, never casual prose)
  assert.equal(c.seCurtainIsReceiptToken('RECEIPT.md'), true)
  assert.equal(c.seCurtainIsReceiptToken('deliverables/task/MAC-CANARY-RECEIPT.md'), true)
  assert.equal(c.seCurtainIsReceiptToken('I will write a receipt soon'), false)
  assert.equal(c.seCurtainIsReceiptToken('receipt'), false)
})

test('collapse-curtain: streaming or running turn never folds while earlier finished turns still collapse', async () => {
  const c = await curtainCoreApi()
  const items = [
    { id: 'u1', role: 'user' },
    { id: 'b1', role: 'bot' },
    { id: 'b2', role: 'bot' }, // Turn 1 finished
    { id: 'u2', role: 'user' },
    { id: 'b3', role: 'bot' },
    { id: 'e2', role: 'event', isIntermediateEvent: true },
    { id: 'act', role: 'activity', isStreaming: true }, // Turn 2 live streaming!
  ]
  const livePlan = c.seCurtainPlan(items, { enabled: true, isGroupRoom: true })
  assert.deepEqual(livePlan.decisions.filter(d => d.hidden).map(d => d.id), ['b1'])
  for (const liveId of ['u2', 'b3', 'e2', 'act']) {
    const dec = livePlan.decisions.find(d => d.id === liveId)
    assert.equal(dec.hidden, false, `${liveId} in streaming turn must stay visible`)
  }

  // roomRunning=true also shields trailing turn even without an activity DOM node
  const runningItems = [
    { id: 'u1', role: 'user' },
    { id: 'b1', role: 'bot' },
    { id: 'b2', role: 'bot' },
    { id: 'u2', role: 'user' },
    { id: 'b3', role: 'bot' },
    { id: 'b4', role: 'bot' },
  ]
  const runPlan = c.seCurtainPlan(runningItems, { enabled: true, isGroupRoom: true, roomRunning: true })
  assert.deepEqual(runPlan.decisions.filter(d => d.hidden).map(d => d.id), ['b1'])
  assert.equal(runPlan.decisions.find(d => d.id === 'b3').hidden, false)
  assert.equal(runPlan.decisions.find(d => d.id === 'b4').hidden, false)
})

test('collapse-curtain: fail-safe preserves unknown/ambiguous roles and non-intermediate events', async () => {
  const c = await curtainCoreApi()
  const items = [
    { id: 'u1', role: 'user' },
    { id: 'b1', role: 'bot' },
    { id: 'mystery', role: 'unknown' },
    { id: 'e-ambig', role: 'event', isIntermediateEvent: false },
    { id: 'b2', role: 'bot' },
    { id: 'b-final', role: 'bot' },
  ]
  const plan = c.seCurtainPlan(items, { enabled: true, isGroupRoom: true })
  assert.equal(plan.decisions.find(d => d.id === 'mystery').hidden, false)
  assert.equal(plan.decisions.find(d => d.id === 'mystery').reason, 'failsafe-unknown')
  assert.equal(plan.decisions.find(d => d.id === 'e-ambig').hidden, false)
  assert.equal(plan.decisions.find(d => d.id === 'e-ambig').reason, 'failsafe-unknown')
  assert.deepEqual(plan.decisions.filter(d => d.hidden).map(d => d.id), ['b1', 'b2'])
})

test('collapse-curtain: bridged time separators fold silently inside spans without inflating count', async () => {
  const c = await curtainCoreApi()
  const items = [
    { id: 'b1', role: 'bot' },
    { id: 'sep1', role: 'separator', isTimeSep: true },
    { id: 'b2', role: 'bot' },
    { id: 'sep2', role: 'separator', isTimeSep: true },
    { id: 'b3', role: 'bot' }, // final bot reply
  ]
  const plan = c.seCurtainPlan(items, { enabled: true, isGroupRoom: true })
  assert.equal(plan.spans.length, 1)
  assert.equal(plan.spans[0].messageCount, 2, 'time separator must not inflate folded message count')
  assert.deepEqual(plan.spans[0].itemIds, ['b1', 'sep1', 'b2'])
  assert.equal(plan.decisions.find(d => d.id === 'sep2').hidden, false, 'separator adjacent to kept final reply stays visible')
})

test('collapse-curtain: DOM integration folds/expands in place, unchains kept replies, syncs header toggle, and disposes tracelessly', async () => {
  const h = await loadCurtainDomHarness({
    lang: 'zh-CN',
    isGroupRoom: true,
    storage: { 'dsh-sidebar-enhance:collapse-curtain-enabled': '1' },
  })
  const { doc, api } = h

  // Header
  const head = doc.createElement('div')
  head.className = 'bt-head'
  const pill = doc.createElement('button')
  pill.className = 'bt-pill'
  const search = doc.createElement('button')
  search.className = 'bt-icon-btn bt-head-search'
  head.appendChild(pill)
  head.appendChild(search)
  doc.body.appendChild(head)

  // Chat flow matching real DS-Bot DOM
  const flow = doc.createElement('div')
  flow.setAttribute('data-slot', 'conversation.chat.flow')
  doc.body.appendChild(flow)

  const makeFlowBot = (key, botId, text, { chained = false, withAvatar = true, withImg = false, withFile = false, withReceiptCode = false, withApproval = false } = {}) => {
    const wrap = doc.createElement('div')
    wrap.className = 'EvIC1a_flowItem'
    wrap.setAttribute('data-chat-flow-kind', 'turn-trigger')
    wrap.setAttribute('data-chat-flow-key', key)
    const slot = doc.createElement('div')
    slot.setAttribute('data-slot', 'conversation.chat.node')
    const msg = doc.createElement('div')
    msg.className = 'bt-group-msg'
    msg.setAttribute('data-bot-id', botId)
    msg.setAttribute('data-bt-message-role', 'response')
    msg.setAttribute('data-bt-message-id', key)
    if (chained) msg.setAttribute('data-chain-prev', '')
    const name = doc.createElement('span')
    name.className = 'bt-group-name'
    name.textContent = botId
    msg.appendChild(name)
    if (withAvatar) {
      const lead = doc.createElement('button')
      lead.className = 'bt-lead'
      const img = doc.createElement('img')
      img.className = 'bt-mark-img'
      lead.appendChild(img)
      msg.appendChild(lead)
    }
    const bubble = doc.createElement('div')
    bubble.className = 'bt-bubble'
    bubble.textContent = text
    if (withImg) {
      const shot = doc.createElement('img')
      shot.setAttribute('src', '/shot.png')
      bubble.appendChild(shot)
    }
    if (withReceiptCode) {
      const code = doc.createElement('code')
      code.textContent = 'RECEIPT.md'
      bubble.appendChild(code)
    }
    msg.appendChild(bubble)
    if (withFile) {
      const pfile = doc.createElement('button')
      pfile.className = 'bt-ufile bt-pfile'
      msg.appendChild(pfile)
    }
    if (withApproval) {
      const card = doc.createElement('div')
      card.className = 'bt-approval'
      card.setAttribute('data-approval-card', '')
      msg.appendChild(card)
    }
    slot.appendChild(msg)
    wrap.appendChild(slot)
    return { wrap, msg }
  }

  const makeStepProcessEvent = (key, text) => {
    const sp = doc.createElement('div')
    sp.setAttribute('data-step-process', 'true')
    sp.setAttribute('data-chat-flow-key', key)
    const body = doc.createElement('div')
    body.setAttribute('data-step-process-body', 'true')
    const node = doc.createElement('div')
    node.setAttribute('data-slot', 'conversation.chat.node')
    const replies = doc.createElement('div')
    replies.className = 'bt-group-replies'
    const ev = doc.createElement('div')
    ev.className = 'bt-event'
    ev.textContent = text
    replies.appendChild(ev)
    node.appendChild(replies)
    body.appendChild(node)
    sp.appendChild(body)
    return { sp, ev }
  }

  // User prompt
  const u1 = doc.createElement('div')
  u1.className = 'EvIC1a_flowItem'
  u1.setAttribute('data-chat-flow-kind', 'user')
  u1.setAttribute('data-chat-flow-key', 'u1')
  const uSlot = doc.createElement('div')
  uSlot.setAttribute('data-slot', 'conversation.chat.node')
  const uMsg = doc.createElement('div')
  uMsg.className = 'bt-umsg'
  uMsg.textContent = 'Check build'
  uSlot.appendChild(uMsg)
  u1.appendChild(uSlot)

  // Intermediate bot chatter (mentions "receipt" in prose -> must STILL fold because not a deliverable!)
  const b1 = makeFlowBot('b1', 'lead-dev', 'Checking now, will produce a receipt later')
  const ev1 = makeStepProcessEvent('ev1', 'qa-gate 开始做了')
  // Deliverable anchor with RECEIPT.md code token
  const bReceipt = makeFlowBot('b2', 'qa-gate', 'Done: ', { withReceiptCode: true })
  // Intermediate bot after receipt
  const b3 = makeFlowBot('b3', 'Chief', 'Reviewing...')
  // Final bot reply (chained from Chief -> must unchain so speaker header stays visible!)
  const bFinal = makeFlowBot('b4', 'Chief', 'All green and shipped.', { chained: true })

  flow.appendChild(u1)
  flow.appendChild(b1.wrap)
  flow.appendChild(ev1.sp)
  flow.appendChild(bReceipt.wrap)
  flow.appendChild(b3.wrap)
  flow.appendChild(bFinal.wrap)

  api.syncCollapseCurtain()

  // Header toggle exists in .bt-head and reflects enabled=true
  const toggleBtn = head.querySelector('[data-se-curtain-toggle]')
  assert.ok(toggleBtn, 'header toggle must mount in .bt-head')
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true')

  // Verify hidden/kept states
  assert.equal(u1.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(b1.wrap.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(ev1.ev.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(ev1.sp.getAttribute('data-se-curtain-empty'), 'true', 'fully hidden step-process wrapper must collapse')
  assert.equal(bReceipt.wrap.hasAttribute('data-se-curtain-hidden'), false, 'RECEIPT.md deliverable must stay visible')
  assert.equal(b3.wrap.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(bFinal.wrap.hasAttribute('data-se-curtain-hidden'), false, 'final bot reply must stay visible')
  assert.equal(bFinal.msg.getAttribute('data-se-curtain-unchain'), 'true', 'chained final reply after curtain must unchain speaker header')

  // Two inline dividers with accurate counts
  const dividers = flow.querySelectorAll('[data-se-curtain-divider]')
  assert.equal(dividers.length, 2)
  assert.match(dividers[0].textContent, /已折叠 2 条中间协作/)
  assert.match(dividers[1].textContent, /已折叠 1 条中间协作/)

  // Click first divider -> expands in place; click again -> collapses back
  dividers[0].click()
  assert.equal(b1.wrap.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(ev1.ev.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(ev1.sp.hasAttribute('data-se-curtain-empty'), false)
  assert.equal(dividers[0].getAttribute('aria-expanded'), 'true')
  assert.match(dividers[0].textContent, /已展开 2 条中间协作/)

  dividers[0].click()
  assert.equal(b1.wrap.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(dividers[0].getAttribute('aria-expanded'), 'false')

  // Click header toggle -> turns off curtain live, restores all messages while keeping toggle OFF
  toggleBtn.click()
  assert.equal(api.seCurtainReadEnabled(), false)
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false')
  assert.equal(doc.querySelectorAll('[data-se-curtain-divider]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-hidden]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-empty]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-unchain]').length, 0)

  // Turn back on, then dispose -> ZERO DOM trace remains (including header toggle)
  toggleBtn.click()
  assert.equal(doc.querySelectorAll('[data-se-curtain-divider]').length, 2)
  h.setLiveFibres(0)
  api.seCurtainDispose()
  assert.equal(doc.querySelectorAll('[data-se-curtain-toggle]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-divider]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-hidden]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-empty]').length, 0)
  assert.equal(doc.querySelectorAll('[data-se-curtain-unchain]').length, 0)
})

test('collapse-curtain: backend normalizeSettings & settings-sync persist collapse-curtain-enabled', async t => {
  const { normalizeSettings, SETTING_KEYS } = await import('../lib/components/sidebar-enhance/index.js')
  assert.ok(SETTING_KEYS.includes('collapse-curtain-enabled'), 'SETTING_KEYS must include collapse-curtain-enabled')
  assert.deepEqual(normalizeSettings({ 'collapse-curtain-enabled': true }), { 'collapse-curtain-enabled': true })
  assert.deepEqual(normalizeSettings({ 'collapse-curtain-enabled': false }), { 'collapse-curtain-enabled': false })
  assert.equal(normalizeSettings({ 'collapse-curtain-enabled': 'yes' }), null)

  const directory = await mkdtemp(join(tmpdir(), 'dsbot-curtain-sync-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const registrations = []
  const ctx = {
    effect(effect) { return effect() },
    connection: { fetch: { register(route) { registrations.push(route); return () => {} } } },
  }
  apply(ctx, { dataPath: join(directory, 'colors.json'), settingsPath: join(directory, 'settings.json') })
  const handler = registrations[1].fetch
  const url = 'http://dsbot.test/api/dsbot-sidebar-enhance/settings'
  const res = await handler(new Request(url, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
    body: JSON.stringify({ rev: 0, settings: { 'collapse-curtain-enabled': true } }),
  }))
  assert.equal(res.status, 200)
  const fetched = await (await handler(new Request(url))).json()
  assert.equal(fetched.settings['collapse-curtain-enabled'], true)

  const syncSrc = await readFile(new URL('../src/client/sidebar-enhance/71-settings-sync.js', import.meta.url), 'utf8')
  const store = new Map()
  let curtainSynced = 0
  let curtainNotified = 0
  const env = new Function('window', 'setTimeout', 'syncCollapseCurtain', 'seCurtainNotifyChange', `${syncSrc}
    return { seSettingParseLocal, seSettingServerAdopt, seSettingReReadAll }
  `)(
    {
      localStorage: {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)) },
      },
      dispatchEvent: () => {},
    },
    () => {},
    () => { curtainSynced++ },
    () => { curtainNotified++ },
  )
  assert.equal(env.seSettingServerAdopt({ 'collapse-curtain-enabled': true }), true)
  assert.equal(store.get('dsh-sidebar-enhance:collapse-curtain-enabled'), '1')
  assert.equal(env.seSettingParseLocal('dsh-sidebar-enhance:collapse-curtain-enabled'), true)
  env.seSettingReReadAll()
  assert.equal(curtainSynced, 1)
  assert.equal(curtainNotified, 1)
})

test('collapse-curtain: non-group chat and .bt-dialog header are untouched; live streaming DOM shields active turn', async () => {
  // 1) Non-group 1-on-1 chat + .bt-dialog .bt-head must get zero toggles and zero folds
  const h1 = await loadCurtainDomHarness({
    lang: 'en-US',
    isGroupRoom: false,
    storage: { 'dsh-sidebar-enhance:collapse-curtain-enabled': '1' },
  })
  const dialog = h1.doc.createElement('div')
  dialog.className = 'bt-dialog'
  const dialogHead = h1.doc.createElement('div')
  dialogHead.className = 'bt-head'
  dialog.appendChild(dialogHead)
  h1.doc.body.appendChild(dialog)
  const soloHead = h1.doc.createElement('div')
  soloHead.className = 'bt-head'
  h1.doc.body.appendChild(soloHead)
  const soloFlow = h1.doc.createElement('div')
  soloFlow.setAttribute('data-slot', 'conversation.chat.flow')
  const msgA = h1.doc.createElement('div')
  msgA.className = 'bt-group-msg'
  const msgB = h1.doc.createElement('div')
  msgB.className = 'bt-group-msg'
  soloFlow.appendChild(msgA)
  soloFlow.appendChild(msgB)
  h1.doc.body.appendChild(soloFlow)

  h1.api.syncCollapseCurtain()
  assert.equal(h1.doc.querySelectorAll('[data-se-curtain-toggle]').length, 0)
  assert.equal(h1.doc.querySelectorAll('[data-se-curtain-divider]').length, 0)
  assert.equal(h1.doc.querySelectorAll('[data-se-curtain-hidden]').length, 0)

  // 2) Live group chat with running hostStatusSource + real image/file/approval/error DOM anchors
  const statusMap = new Map([['room-live', { running: true }]])
  const h2 = await loadCurtainDomHarness({
    lang: 'en-US',
    isGroupRoom: true,
    storage: { 'dsh-sidebar-enhance:collapse-curtain-enabled': '1' },
    hostStatusSource: { getSnapshot: () => statusMap },
  })
  const conv = h2.doc.createElement('div')
  conv.setAttribute('data-conversation-session', 'room-live')
  const flow2 = h2.doc.createElement('div')
  flow2.setAttribute('data-slot', 'conversation.chat.flow')
  conv.appendChild(flow2)
  h2.doc.body.appendChild(conv)

  const addBot = (key, opts = {}) => {
    const item = h2.doc.createElement('div')
    item.setAttribute('data-chat-flow-kind', 'turn-trigger')
    item.setAttribute('data-chat-flow-key', key)
    const msg = h2.doc.createElement('div')
    msg.className = 'bt-group-msg'
    msg.setAttribute('data-bt-message-id', key)
    if (opts.img) {
      const im = h2.doc.createElement('img')
      im.setAttribute('src', '/preview.png')
      msg.appendChild(im)
    }
    if (opts.file) {
      const f = h2.doc.createElement('button')
      f.className = 'bt-pfile'
      msg.appendChild(f)
    }
    if (opts.ask) {
      const q = h2.doc.createElement('div')
      q.className = 'bt-q-inline'
      msg.appendChild(q)
    }
    item.appendChild(msg)
    flow2.appendChild(item)
    return item
  }
  const addUser = (key) => {
    const item = h2.doc.createElement('div')
    item.setAttribute('data-chat-flow-kind', 'user')
    item.setAttribute('data-chat-flow-key', key)
    const u = h2.doc.createElement('div')
    u.className = 'bt-umsg'
    item.appendChild(u)
    flow2.appendChild(item)
    return item
  }

  // Turn 1 (settled): u1 -> b1 (fold) -> bImg (keep) -> bAsk (keep) -> bFile (keep) -> b2 (fold) -> bEnd (keep)
  addUser('u1')
  const t1Fold1 = addBot('t1-b1')
  const t1Img = addBot('t1-img', { img: true })
  const t1Ask = addBot('t1-ask', { ask: true })
  const t1File = addBot('t1-file', { file: true })
  const t1Fold2 = addBot('t1-b2')
  const t1Final = addBot('t1-final')
  // Turn 2 (actively running via hostStatusSource): u2 -> bLive1 -> bLive2 -> MUST NOT FOLD!
  addUser('u2')
  const t2Live1 = addBot('t2-b1')
  const t2Live2 = addBot('t2-b2')

  h2.api.syncCollapseCurtain()
  assert.equal(t1Fold1.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(t1Img.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(t1Ask.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(t1File.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(t1Fold2.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(t1Final.hasAttribute('data-se-curtain-hidden'), false)
  assert.equal(t2Live1.hasAttribute('data-se-curtain-hidden'), false, 'running turn must not fold')
  assert.equal(t2Live2.hasAttribute('data-se-curtain-hidden'), false, 'running turn must not fold')

  // Once room finishes running, Turn 2 intermediate message folds cleanly while Turn 2 final stays visible
  statusMap.set('room-live', { running: false })
  h2.api.syncCollapseCurtain()
  assert.equal(t2Live1.getAttribute('data-se-curtain-hidden'), 'true')
  assert.equal(t2Live2.hasAttribute('data-se-curtain-hidden'), false)
})

/* ---- Menu Top-Right Icon Flyout + Room Peek (UX-3) ------------------------ */
async function menuFlyoutCoreApi() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> MENU-FLYOUT-CORE'
  const endMarker = '// <<< MENU-FLYOUT-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'MENU-FLYOUT-CORE start marker must exist in lib/client.js')
  assert.notEqual(end, -1, 'MENU-FLYOUT-CORE end marker must exist in lib/client.js')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start, end)
  return {
    source,
    ...new Function(`${core}
      return {
        seMenuFlyoutComputeRect,
        sePeekComputeRect,
        sePeekExtractMessages,
        sePeekExtractMarkdownImages,
      }`)(),
  }
}

async function loadMenuFlyoutDomHarness(opts = {}) {
  const src = await readFile(new URL('../src/client/sidebar-enhance/82-menu-flyout-peek.js', import.meta.url), 'utf8')
  const headerSrc = await readFile(new URL('../src/client/sidebar-enhance/00-header.js', import.meta.url), 'utf8')

  const storageMap = new Map(Object.entries(opts.storage || {}))
  const listeners = new Map()
  const winListeners = new Map()
  const addTo = (map, type, fn) => {
    if (!map.has(type)) map.set(type, new Set())
    map.get(type).add(fn)
  }
  const removeFrom = (map, type, fn) => {
    const s = map.get(type)
    if (s) s.delete(fn)
  }

  class MiniEl {
    constructor(tag) {
      this.tagName = String(tag || 'DIV').toUpperCase()
      this.nodeType = 1
      this.attrs = new Map()
      this.children = []
      this.parentNode = null
      this.className = ''
      this.style = {}
      this.disabled = false
      this.hidden = false
      this._text = ''
      this._rect = { left: 60, top: 100, right: 266, bottom: 340, width: 206, height: 240 }
      this.listeners = new Map()
      this.classList = {
        add: (...names) => {
          const cur = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          names.forEach(n => cur.add(n))
          this.className = [...cur].join(' ')
        },
        remove: (...names) => {
          const cur = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          names.forEach(n => cur.delete(n))
          this.className = [...cur].join(' ')
        },
        contains: n => String(this.className || '').split(/\s+/).includes(n),
      }
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === doc.body || cur === doc.documentElement) return true
        cur = cur.parentNode
      }
      return false
    }
    get textContent() {
      if (this.children.length === 0) return this._text
      return this.children.map(c => c.textContent).join('')
    }
    set textContent(v) {
      this.children = []
      this._text = String(v == null ? '' : v)
    }
    get firstChild() { return this.children[0] || null }
    setAttribute(k, v) { this.attrs.set(k, String(v)) }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null }
    hasAttribute(k) { return this.attrs.has(k) }
    removeAttribute(k) { this.attrs.delete(k) }
    getBoundingClientRect() {
      const left = Number.isFinite(parseFloat(this.style.left)) ? parseFloat(this.style.left) : this._rect.left
      const top = Number.isFinite(parseFloat(this.style.top)) ? parseFloat(this.style.top) : this._rect.top
      const width = Number.isFinite(parseFloat(this.style.width)) ? parseFloat(this.style.width) : this._rect.width
      const height = Number.isFinite(parseFloat(this.style.height)) ? parseFloat(this.style.height) : this._rect.height
      return { left, top, width, height, right: left + width, bottom: top + height }
    }
    appendChild(child) {
      if (child.parentNode) child.remove()
      child.parentNode = this
      this.children.push(child)
      return child
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) {
        this.children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this)
    }
    addEventListener(type, fn) { addTo(this.listeners, type, fn) }
    removeEventListener(type, fn) { removeFrom(this.listeners, type, fn) }
    dispatchEvent(ev) {
      const e = ev || {}
      e.target = e.target || this
      e.preventDefault = e.preventDefault || (() => {})
      e.stopPropagation = e.stopPropagation || (() => { e._stopped = true })
      const set = this.listeners.get(e.type)
      if (set) for (const fn of [...set]) fn.call(this, e)
      if (!e._stopped && this.parentNode && e.bubbles !== false) this.parentNode.dispatchEvent(e)
      return true
    }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim()
        if (!s) return false
        const attrRe = /^\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/
        const am = attrRe.exec(s)
        if (am) {
          if (!this.hasAttribute(am[1])) return false
          return am[2] === undefined ? true : this.getAttribute(am[1]) === am[2]
        }
        if (s.startsWith('.')) return this.classList.contains(s.slice(1))
        return this.tagName.toLowerCase() === s.toLowerCase()
      })
    }
    closest(sel) {
      let cur = this
      while (cur) {
        if (typeof cur.matches === 'function' && cur.matches(sel)) return cur
        cur = cur.parentNode
      }
      return null
    }
    querySelectorAll(sel) {
      const out = []
      const walk = node => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
  }

  const doc = {
    documentElement: new MiniEl('html'),
    body: new MiniEl('body'),
    createElement: tag => {
      const el = new MiniEl(tag)
      if (tag === 'div') el._rect = { left: 0, top: 0, right: 38, bottom: 100, width: 38, height: 100 }
      return el
    },
    createElementNS: (_ns, tag) => new MiniEl(tag),
    querySelector: sel => doc.body.querySelector(sel),
    querySelectorAll: sel => doc.body.querySelectorAll(sel),
    addEventListener: (type, fn) => addTo(listeners, type, fn),
    removeEventListener: (type, fn) => removeFrom(listeners, type, fn),
    dispatchEvent: ev => {
      const set = listeners.get(ev.type)
      if (set) for (const fn of [...set]) fn(ev)
      return true
    },
  }
  doc.documentElement.lang = opts.lang || 'zh-CN'
  doc.documentElement.appendChild(doc.body)

  const win = {
    innerWidth: opts.vw || 1280,
    innerHeight: opts.vh || 900,
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => { storageMap.set(k, String(v)) },
      removeItem: k => { storageMap.delete(k) },
    },
    addEventListener: (type, fn) => addTo(winListeners, type, fn),
    removeEventListener: (type, fn) => removeFrom(winListeners, type, fn),
    dispatchEvent: ev => {
      const set = winListeners.get(ev.type)
      if (set) for (const fn of [...set]) fn(ev)
      return true
    },
  }

  const state = {
    focusRooms: new Set(opts.focusRooms || []),
    focusEnabled: opts.focusEnabled !== false,
    unreadIds: new Set(opts.unreadIds || []),
    dismissCalls: 0,
    kickCalls: 0,
    syncFfCalls: 0,
    syncPillsCalls: 0,
    fetchCalls: [],
    abortedSignals: 0,
  }

  const fetchMock = async (url, init) => {
    const body = init && init.body ? JSON.parse(init.body) : {}
    state.fetchCalls.push({ url, body })
    if (init && init.signal) {
      init.signal.addEventListener('abort', () => { state.abortedSignals++ })
    }
    if (typeof opts.fetchHandler === 'function') {
      return opts.fetchHandler(url, body, init)
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, value: { items: [] } }),
      json: async () => ({ ok: true, value: { items: [] } }),
    }
  }

  const observers = []
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; this.disconnected = false; observers.push(this) }
    observe(target, cfg) { this.target = target; this.cfg = cfg }
    disconnect() { this.disconnected = true }
    trigger(recs = []) { if (!this.disconnected) this.cb(recs) }
  }

  const env = new Function(
    'document', 'window', 'localStorage', 'fetch', 'AbortController', 'MutationObserver',
    'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout',
    'SE_MENU_FLYOUT_ATTR', 'SE_PEEK_CARD_ATTR', 'FIBRE', 'liveFibres',
    'seMenuSecTruth', 'seMenuSecMembers', 'seMenuDismiss', 'seMenuKickPass',
    'seFocusFloatReadEnabled', 'seFocusFloatHas', 'seFocusFloatExtract', 'seFocusFloatRestore',
    'syncFocusFloat', 'syncPills', 'readUnreadMarks',
    `${src}
    return {
      seMenuFlyoutSync,
      seMenuFlyoutHide,
      seMenuFlyoutDispose,
      sePeekOpen,
      sePeekClose,
      seMenuFlyoutComputeRect,
      sePeekComputeRect,
      sePeekExtractMessages,
      seMenuMarkReadTarget,
    }`
  )(
    doc, win, win.localStorage, fetchMock, AbortController, FakeMutationObserver,
    fn => { fn(); return 1 }, () => {}, setTimeout, clearTimeout,
    'data-se-menu-flyout', 'data-se-peek-card', { id: 'f1' }, () => 1,
    opts.truthFn || (() => ({ roster: null, actions: null, sectionId: null, kind: null, id: null })),
    (roster, secId) => {
      const out = []
      for (const arr of [roster?.bots, roster?.rooms]) {
        if (!Array.isArray(arr)) continue
        for (const it of arr) if (it && it.sectionId === secId) out.push(it)
      }
      return out
    },
    (_m, acts) => { state.dismissCalls++; if (acts && acts.closeMenu) acts.closeMenu() },
    () => { state.kickCalls++ },
    () => state.focusEnabled,
    id => state.focusRooms.has(String(id)),
    id => { state.focusRooms.add(String(id)); return true },
    id => { state.focusRooms.delete(String(id)); return true },
    () => { state.syncFfCalls++ },
    () => { state.syncPillsCalls++ },
    () => new Set(state.unreadIds),
  )

  return { doc, win, state, env, observers, headerSrc }
}

test('menu-flyout-peek: MENU-FLYOUT-CORE viewport placement & flip-clamp on 1280x900 and 584x900', async () => {
  const api = await menuFlyoutCoreApi()

  // 1) Desktop 1280x900: anchors cleanly to top-right outside .bt-menu with zero overlap
  const m1 = { left: 72, top: 120, right: 280, bottom: 380, width: 208, height: 260 }
  const f1 = api.seMenuFlyoutComputeRect(m1, { width: 38, height: 96 }, { width: 1280, height: 900 })
  assert.equal(f1.side, 'right')
  assert.equal(f1.orient, 'col')
  assert.ok(f1.left >= m1.right + 4, 'flyout must sit outside right edge of .bt-menu')
  assert.equal(f1.top, m1.top)
  assert.ok(f1.left + 38 <= 1280 - 8)

  // 2) Narrow 584x900 near right edge: flips to top-left outside .bt-menu without overflowing viewport
  const mRight = { left: 370, top: 140, right: 576, bottom: 400, width: 206, height: 260 }
  const fFlip = api.seMenuFlyoutComputeRect(mRight, { width: 38, height: 96 }, { width: 584, height: 900 })
  assert.equal(fFlip.side, 'left')
  assert.ok(fFlip.left + 38 <= mRight.left - 4, 'flipped flyout must sit outside left edge of .bt-menu')
  assert.ok(fFlip.left >= 8)

  // 3) Ultra-narrow fallback: flips above .bt-menu as horizontal row when neither side fits
  const mFull = { left: 10, top: 120, right: 270, bottom: 360, width: 260, height: 240 }
  const fTop = api.seMenuFlyoutComputeRect(mFull, { width: 38, height: 96, rowWidth: 104, rowHeight: 38 }, { width: 280, height: 600 })
  assert.equal(fTop.side, 'top')
  assert.equal(fTop.orient, 'row')
  assert.ok(fTop.top + 38 <= mFull.top - 4)
  assert.ok(fTop.left >= 8 && fTop.left + 104 <= 280 - 8)

  // 4) Room Peek placement on 584x900 rail menu: adapts width to fit beside flyout with ZERO overlap and ZERO overflow
  const mRail = { left: 60, top: 120, right: 266, bottom: 380, width: 206, height: 260 }
  const fRail = api.seMenuFlyoutComputeRect(mRail, { width: 38, height: 96 }, { width: 584, height: 900 })
  const flyoutRect = { left: fRail.left, top: fRail.top, right: fRail.left + 38, bottom: fRail.top + 96, width: 38, height: 96 }
  const peek584 = api.sePeekComputeRect(mRail, flyoutRect, { width: 304, height: 280 }, { width: 584, height: 900 })
  assert.ok(peek584.left >= flyoutRect.right + 4, 'peek card must not overlap flyout')
  assert.ok(peek584.left + peek584.width <= 584 - 8, 'peek card must clamp inside 584px viewport')
  assert.ok(peek584.width >= 220, 'peek card must remain readable')
})

test('menu-flyout-peek: MENU-FLYOUT-CORE extracts latest 2-3 substantive messages, image thumbnails, and deliverable chips', async () => {
  const api = await menuFlyoutCoreApi()
  const items = [
    { id: '1', kind: 'user', text: 'First older message', time: 1000, sessionId: 's1' },
    { id: '2', kind: 'bot', name: 'lead-dev', text: '[PASS]', time: 2000, sessionId: 's1' },
    { id: '3', kind: 'event', event: 'working', name: 'lead-dev', time: 2500, sessionId: 's1' },
    {
      id: '4', kind: 'user', text: 'Please check this screenshot', time: 3000, sessionId: 's1',
      imageRefs: [{ attachmentId: 'att-1', mime: 'image/png', name: 'shot.png' }],
    },
    {
      id: '5', kind: 'bot', name: 'dev-ui', botId: 'b-ui',
      text: 'Fixed the overlap.\n![preview](/tmp/after.png)\nSee report below.',
      time: 4000, sessionId: 's1',
      files: [
        { name: 'RECEIPT.md', path: '/deliver/RECEIPT.md' },
        { name: 'hero.webp', path: '/deliver/hero.webp' },
      ],
    },
    { id: '6', kind: 'event', event: 'done', name: 'dev-ui', time: 4100, sessionId: 's1' },
    { id: '7', kind: 'bot', name: 'qa-gate', text: 'Verified PASS on 1280x900 and 584x900.', time: 5000, sessionId: 's1' },
  ]

  const extracted = api.sePeekExtractMessages(items, { limit: 3, fallbackSessionId: 's1', zh: true })
  assert.equal(extracted.length, 3, 'must pick latest 3 substantive messages')
  assert.deepEqual(extracted.map(m => m.id), ['4', '5', '7'], 'must skip [PASS] and working/done events and keep chronological order')
  assert.equal(extracted[0].thumbs.length, 1)
  assert.equal(extracted[0].thumbs[0].kind, 'image')
  assert.equal(extracted[0].thumbs[0].attachmentId, 'att-1')
  assert.equal(extracted[1].thumbs.length, 2, 'must extract both markdown image and image deliverable')
  assert.equal(extracted[1].thumbs[0].path, '/tmp/after.png')
  assert.equal(extracted[1].thumbs[1].path, '/deliver/hero.webp')
  assert.equal(extracted[1].files.length, 1, 'non-image deliverable stays as file chip')
  assert.equal(extracted[1].files[0].name, 'RECEIPT.md')
  assert.equal(extracted[1].text.includes('![preview]'), false, 'markdown image syntax must be stripped from text excerpt')
})

test('menu-flyout-peek: DOM flyout, read-only Room Peek, mark-read, and zero-trace cleanup', async () => {
  const openSessionCalls = []
  const beginVisitCalls = []
  const clearUnreadCalls = []
  const closeMenuCalls = []
  const actions = {
    openSession: id => openSessionCalls.push(id),
    beginVisit: id => beginVisitCalls.push(id),
    clearUnread: id => clearUnreadCalls.push(id),
    closeMenu: () => closeMenuCalls.push(1),
    setFlags: () => {},
  }
  const roster = {
    roomsById: { 'room-alpha': { id: 'room-alpha', name: 'Alpha Room', sessionId: 'room-alpha', sectionId: 'sec-1' } },
    byId: { 'bot-1': { id: 'bot-1', name: 'Helper Bot', sessionId: 'sess-b1', sectionId: 'sec-1' } },
    rooms: [{ id: 'room-alpha', name: 'Alpha Room', sessionId: 'room-alpha', sectionId: 'sec-1' }],
    bots: [{ id: 'bot-1', name: 'Helper Bot', sessionId: 'sess-b1', sectionId: 'sec-1' }],
    sections: [{ id: 'sec-1', name: 'Core' }],
  }

  let activeTruth = { roster, actions, sectionId: null, kind: 'room', id: 'room-alpha' }
  const h = await loadMenuFlyoutDomHarness({
    vw: 1280,
    vh: 900,
    unreadIds: ['room-alpha'],
    truthFn: () => activeTruth,
    fetchHandler: async (_url, body) => {
      if (body.endpoint === 'room-chat') {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            ok: true,
            value: {
              roomId: 'room-alpha',
              items: [
                {
                  id: 'm1', kind: 'user', text: 'Check the mockup', time: 1700000001000, sessionId: 'room-alpha',
                  imageRefs: [{ attachmentId: 'img-1', mime: 'image/png', name: 'mock.png' }],
                },
                {
                  id: 'm2', kind: 'bot', name: 'dev-ui', text: 'Looks sharp and clamped.', time: 1700000005000, sessionId: 'room-alpha',
                  files: [{ name: 'UX3-RECEIPT.md', path: '/deliver/UX3-RECEIPT.md' }],
                },
              ],
            },
          }),
        }
      }
      if (body.endpoint === 'image') {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            ok: true,
            value: { mime: 'image/png', data: 'iVBORw0KGgo=' },
          }),
        }
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, value: { items: [] } }) }
    },
  })

  // Simulate an active chat scroll container that MUST NOT lose scrollTop
  const chatScroll = h.doc.createElement('div')
  chatScroll.className = 'bt-chat-rows'
  chatScroll.scrollTop = 432
  h.doc.body.appendChild(chatScroll)

  const menu = h.doc.createElement('div')
  menu.className = 'bt-menu'
  const nativeBtn = h.doc.createElement('button')
  nativeBtn.setAttribute('role', 'menuitem')
  menu.appendChild(nativeBtn)
  h.doc.body.appendChild(menu)

  // 1) Sync flyout on room menu -> zero rows added to .bt-menu; flyout mounted on body with 3 icon buttons
  h.env.seMenuFlyoutSync(menu)
  assert.equal(menu.children.length, 1, 'flyout must NOT add rows inside .bt-menu')
  const flyout = h.doc.querySelector('[data-se-menu-flyout]')
  assert.ok(flyout, 'flyout must mount on document.body')
  const btns = flyout.querySelectorAll('button')
  assert.deepEqual(btns.map(b => b.getAttribute('data-se-flyout-act')), ['peek', 'mark-read', 'focus-float'])

  // 2) Click Peek icon -> read-only fetch room-chat + thumbnail, zero session switch, scrollTop preserved
  const peekBtn = btns[0]
  peekBtn.dispatchEvent({ type: 'click', bubbles: true })
  await new Promise(r => setTimeout(r, 20))
  const card = h.doc.querySelector('[data-se-peek-card]')
  assert.ok(card, 'Room Peek card must appear on clicking Peek icon')
  assert.equal(openSessionCalls.length, 0, 'Room Peek must NEVER switch active conversation')
  assert.equal(beginVisitCalls.length, 0, 'Room Peek must NEVER call beginVisit')
  assert.equal(chatScroll.scrollTop, 432, 'Room Peek must NEVER alter active scroll position')
  assert.ok(h.state.fetchCalls.some(c => c.body.endpoint === 'room-chat' && c.body.payload.roomId === 'room-alpha'))
  assert.ok(h.state.fetchCalls.some(c => c.body.endpoint === 'image' && c.body.payload.attachmentId === 'img-1'))
  assert.ok(card.textContent.includes('Looks sharp and clamped.'))
  assert.ok(card.textContent.includes('UX3-RECEIPT.md'))
  const thumbImg = card.querySelector('img')
  assert.ok(thumbImg && thumbImg.getAttribute('src') === 'data:image/png;base64,iVBORw0KGgo=')

  // 3) One-click Mark Read inside Peek card clears unread without switching session
  const peekMarkRead = card.querySelector('[data-se-peek-mark-read]')
  assert.ok(peekMarkRead, 'Peek card must provide one-click mark-as-read button')
  peekMarkRead.dispatchEvent({ type: 'click', bubbles: true })
  assert.deepEqual(clearUnreadCalls, ['room-alpha'])
  assert.equal(openSessionCalls.length, 0)

  // 4) Escape cleans up BOTH flyout and Room Peek card with zero leftovers
  h.doc.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault: () => {}, stopPropagation: () => {} })
  assert.equal(h.doc.querySelector('[data-se-menu-flyout]'), null, 'Escape must remove flyout')
  assert.equal(h.doc.querySelector('[data-se-peek-card]'), null, 'Escape must remove Room Peek card')

  // 5) Re-open, then menu data-leaving cleans up immediately
  h.env.seMenuFlyoutSync(menu)
  assert.ok(h.doc.querySelector('[data-se-menu-flyout]'))
  menu.setAttribute('data-leaving', '')
  h.observers.forEach(o => o.trigger([{ type: 'attributes', attributeName: 'data-leaving', target: menu }]))
  assert.equal(h.doc.querySelector('[data-se-menu-flyout]'), null, 'menu leaving must tear down flyout immediately')

  // 6) Non-sidebar .bt-menu gets NO flyout; dispose leaves zero DOM behind
  menu.removeAttribute('data-leaving')
  activeTruth = { roster: null, actions: null, sectionId: null, kind: null, id: null }
  h.env.seMenuFlyoutSync(menu)
  assert.equal(h.doc.querySelector('[data-se-menu-flyout]'), null, 'non-sidebar .bt-menu must not get flyout')

  activeTruth = { roster, actions, sectionId: null, kind: 'room', id: 'room-alpha' }
  h.env.seMenuFlyoutSync(menu)
  assert.ok(h.doc.querySelector('[data-se-menu-flyout]'))
  h.env.seMenuFlyoutDispose()
  assert.equal(h.doc.querySelector('[data-se-menu-flyout]'), null, 'dispose must remove flyout')
  assert.equal(h.doc.querySelector('[data-se-peek-card]'), null, 'dispose must remove peek card')
})

test('menu-flyout-peek: bot DM, section bulk mark-read/focus, outside-click cleanup, and in-flight abort', async () => {
  const clearUnreadCalls = []
  const actions = {
    openSession: () => { throw new Error('openSession must never be called by flyout or peek') },
    clearUnread: id => clearUnreadCalls.push(id),
    closeMenu: () => {},
    setFlags: () => {},
  }
  const roster = {
    roomsById: {
      'room-1': { id: 'room-1', name: 'Room One', sessionId: 'room-1', sectionId: 'sec-a' },
      'room-2': { id: 'room-2', name: 'Room Two', sessionId: 'room-2', sectionId: 'sec-a' },
    },
    byId: {
      'bot-dm': { id: 'bot-dm', name: 'DM Bot', sessionId: 'sess-dm', sectionId: 'sec-a' },
    },
    rooms: [
      { id: 'room-1', name: 'Room One', sessionId: 'room-1', sectionId: 'sec-a' },
      { id: 'room-2', name: 'Room Two', sessionId: 'room-2', sectionId: 'sec-a' },
    ],
    bots: [{ id: 'bot-dm', name: 'DM Bot', sessionId: 'sess-dm', sectionId: 'sec-a' }],
    sections: [{ id: 'sec-a', name: 'Sec A' }],
  }

  let activeTruth = { roster, actions, sectionId: null, kind: 'bot', id: 'bot-dm' }
  let pendingResolve = null
  const h = await loadMenuFlyoutDomHarness({
    vw: 584,
    vh: 900,
    unreadIds: ['room-2', 'bot-dm'],
    truthFn: () => activeTruth,
    fetchHandler: async (_url, body, init) => {
      if (body.endpoint === 'chat') {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            ok: true,
            value: {
              sessionId: 'sess-dm',
              items: [{ id: 'b1', kind: 'bot', text: 'DM latest reply', time: 1700000010000 }],
            },
          }),
        }
      }
      // Delay room-chat so we can verify AbortController aborts on outside click
      return await new Promise((resolve, reject) => {
        pendingResolve = resolve
        if (init && init.signal) {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')))
        }
      })
    },
  })

  const menu = h.doc.createElement('div')
  menu.className = 'bt-menu'
  h.doc.body.appendChild(menu)

  // 1) Bot DM menu gets 2 icons (peek + mark-read, no focus-float) and peeks via /api/bot chat
  h.env.seMenuFlyoutSync(menu)
  const botBtns = h.doc.querySelector('[data-se-menu-flyout]').querySelectorAll('button')
  assert.deepEqual(botBtns.map(b => b.getAttribute('data-se-flyout-act')), ['peek', 'mark-read'])
  botBtns[0].dispatchEvent({ type: 'click', bubbles: true })
  await new Promise(r => setTimeout(r, 15))
  assert.ok(h.state.fetchCalls.some(c => c.body.endpoint === 'chat' && c.body.payload.botId === 'bot-dm'))
  assert.ok(h.doc.querySelector('[data-se-peek-card]').textContent.includes('DM latest reply'))

  // 2) Outside pointerdown removes both flyout and peek card cleanly
  const blank = h.doc.createElement('div')
  h.doc.body.appendChild(blank)
  h.doc.dispatchEvent({ type: 'pointerdown', target: blank })
  assert.equal(h.doc.querySelector('[data-se-menu-flyout]'), null)
  assert.equal(h.doc.querySelector('[data-se-peek-card]'), null)

  // 3) Section menu: peek targets first unread room (room-2), outside click aborts in-flight fetch
  activeTruth = { roster, actions, sectionId: 'sec-a', kind: 'section', id: 'sec-a' }
  h.env.seMenuFlyoutSync(menu)
  const secBtns = h.doc.querySelector('[data-se-menu-flyout]').querySelectorAll('button')
  assert.deepEqual(secBtns.map(b => b.getAttribute('data-se-flyout-act')), ['peek', 'mark-read', 'focus-float'])
  secBtns[0].dispatchEvent({ type: 'click', bubbles: true })
  assert.ok(h.state.fetchCalls.some(c => c.body.endpoint === 'room-chat' && c.body.payload.roomId === 'room-2'))
  h.doc.dispatchEvent({ type: 'pointerdown', target: blank })
  assert.ok(h.state.abortedSignals >= 1, 'closing peek while in-flight must abort fetch')
  if (pendingResolve) pendingResolve({ ok: true, status: 200, text: async () => '{"ok":true,"value":{"items":[]}}' })

  // 4) Section mark-read clears unread across all section members; focus-float extracts section rooms
  h.env.seMenuFlyoutSync(menu)
  h.doc.querySelector('[data-se-flyout-act="mark-read"]').dispatchEvent({ type: 'click', bubbles: true })
  assert.ok(clearUnreadCalls.includes('room-1') && clearUnreadCalls.includes('room-2') && clearUnreadCalls.includes('bot-dm'))

  h.env.seMenuFlyoutSync(menu)
  h.doc.querySelector('[data-se-flyout-act="focus-float"]').dispatchEvent({ type: 'click', bubbles: true })
  assert.ok(h.state.focusRooms.has('room-1') && h.state.focusRooms.has('room-2'))

  // 5) recIsOwnMutation recognizes flyout and peek attributes
  assert.ok(h.headerSrc.includes('SE_MENU_FLYOUT_ATTR') && h.headerSrc.includes('SE_PEEK_CARD_ATTR'))
})

/* ---- Ambient Drop-to-Room (UX-4) ------------------------------------------ */
async function ambientDropCoreApi() {
  const source = await readFile(clientUrl, 'utf8')
  const startMarker = '// >>> AMBIENT-DROP-CORE'
  const endMarker = '// <<< AMBIENT-DROP-CORE'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  assert.notEqual(start, -1, 'AMBIENT-DROP-CORE start marker must exist in lib/client.js')
  assert.notEqual(end, -1, 'AMBIENT-DROP-CORE end marker must exist in lib/client.js')
  assert.equal(source.indexOf(startMarker, start + 1), -1)
  assert.equal(source.indexOf(endMarker, end + 1), -1)
  assert.ok(end > start)
  const core = source.slice(start, end)
  return {
    source,
    ...new Function(`${core}
      return {
        seDropComputeBarRect,
        seDropExtractPayload,
        seDropHasDragPayload,
        seDropComposeText,
        seDropBytesToBase64,
      }`)(),
  }
}

async function loadAmbientDropDomHarness(opts = {}) {
  const src = await readFile(new URL('../src/client/sidebar-enhance/83-ambient-drop.js', import.meta.url), 'utf8')
  const headerSrc = await readFile(new URL('../src/client/sidebar-enhance/00-header.js', import.meta.url), 'utf8')

  const docListeners = new Map()
  const winListeners = new Map()
  const addTo = (map, type, fn) => {
    if (!map.has(type)) map.set(type, new Set())
    map.get(type).add(fn)
  }
  const removeFrom = (map, type, fn) => {
    const s = map.get(type)
    if (s) s.delete(fn)
  }
  const countMap = map => {
    let n = 0
    for (const s of map.values()) n += s.size
    return n
  }

  class MiniEl {
    constructor(tag) {
      this.tagName = String(tag || 'DIV').toUpperCase()
      this.nodeType = 1
      this.attrs = new Map()
      this.children = []
      this.parentNode = null
      this.className = ''
      this.style = {}
      this.disabled = false
      this.hidden = false
      this.value = ''
      this.type = ''
      this.placeholder = ''
      this.focused = false
      this._text = ''
      this._rect = { left: 16, top: 140, right: 92, bottom: 196, width: 76, height: 56 }
      this.listeners = new Map()
      this.classList = {
        add: (...names) => {
          const cur = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          names.forEach(n => cur.add(n))
          this.className = [...cur].join(' ')
        },
        remove: (...names) => {
          const cur = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          names.forEach(n => cur.delete(n))
          this.className = [...cur].join(' ')
        },
        contains: n => String(this.className || '').split(/\s+/).includes(n),
      }
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === doc.body || cur === doc.documentElement) return true
        cur = cur.parentNode
      }
      return false
    }
    get textContent() {
      if (this.children.length === 0) return this._text
      return this.children.map(c => c.textContent).join('')
    }
    set textContent(v) {
      this.children = []
      this._text = String(v == null ? '' : v)
    }
    get firstChild() { return this.children[0] || null }
    setAttribute(k, v) {
      this.attrs.set(k, String(v))
      if (k === 'class') this.className = String(v)
    }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null }
    hasAttribute(k) { return this.attrs.has(k) }
    removeAttribute(k) { this.attrs.delete(k) }
    focus() { this.focused = true }
    select() {}
    setSelectionRange() {}
    contains(node) {
      let cur = node
      while (cur) {
        if (cur === this) return true
        cur = cur.parentNode
      }
      return false
    }
    getBoundingClientRect() {
      const left = Number.isFinite(parseFloat(this.style.left)) ? parseFloat(this.style.left) : this._rect.left
      const top = Number.isFinite(parseFloat(this.style.top)) ? parseFloat(this.style.top) : this._rect.top
      const width = Number.isFinite(parseFloat(this.style.width)) ? parseFloat(this.style.width) : this._rect.width
      const height = Number.isFinite(parseFloat(this.style.height)) ? parseFloat(this.style.height) : this._rect.height
      return { left, top, width, height, right: left + width, bottom: top + height }
    }
    appendChild(child) {
      if (child.parentNode) child.remove()
      child.parentNode = this
      this.children.push(child)
      return child
    }
    removeChild(child) {
      const idx = this.children.indexOf(child)
      if (idx >= 0) {
        this.children.splice(idx, 1)
        child.parentNode = null
      }
      return child
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this)
    }
    addEventListener(type, fn) { addTo(this.listeners, type, fn) }
    removeEventListener(type, fn) { removeFrom(this.listeners, type, fn) }
    dispatchEvent(ev) {
      const e = ev || {}
      e.target = e.target || this
      e.defaultPrevented = !!e.defaultPrevented
      const origPrevent = e.preventDefault
      e.preventDefault = () => {
        e.defaultPrevented = true
        if (origPrevent) origPrevent()
      }
      e.stopPropagation = e.stopPropagation || (() => { e._stopped = true })
      const set = this.listeners.get(e.type)
      if (set) for (const fn of [...set]) fn.call(this, e)
      if (!e._stopped && this.parentNode && e.bubbles !== false) this.parentNode.dispatchEvent(e)
      return !e.defaultPrevented
    }
    matchesSimple(sel) {
      const s = sel.trim()
      if (!s) return false
      // Parse compound selector like button.bt-row[data-room-id="x"]
      const re = /([a-zA-Z0-9_-]+)?((?:\.[a-zA-Z0-9_-]+|\[[^=\]]+(?:=["']?[^"'\]]*["']?)?\])*)/
      const m = re.exec(s)
      if (!m || m[0] !== s) return false
      if (m[1] && this.tagName.toLowerCase() !== m[1].toLowerCase()) return false
      const rest = m[2] || ''
      const tokRe = /\.([a-zA-Z0-9_-]+)|\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]/g
      let t
      while ((t = tokRe.exec(rest)) !== null) {
        if (t[1]) {
          if (!this.classList.contains(t[1])) return false
        } else if (t[2]) {
          if (!this.hasAttribute(t[2])) return false
          if (t[3] !== undefined && this.getAttribute(t[2]) !== t[3]) return false
        }
      }
      return true
    }
    matches(sel) {
      return sel.split(',').some(raw => {
        const parts = raw.trim().split(/\s+/).filter(Boolean)
        if (!parts.length) return false
        if (!this.matchesSimple(parts[parts.length - 1])) return false
        let cur = this.parentNode
        for (let i = parts.length - 2; i >= 0; i--) {
          let found = false
          while (cur) {
            if (typeof cur.matchesSimple === 'function' && cur.matchesSimple(parts[i])) {
              found = true
              cur = cur.parentNode
              break
            }
            cur = cur.parentNode
          }
          if (!found) return false
        }
        return true
      })
    }
    closest(sel) {
      let cur = this
      while (cur) {
        if (typeof cur.matches === 'function' && cur.matches(sel)) return cur
        cur = cur.parentNode
      }
      return null
    }
    querySelectorAll(sel) {
      const out = []
      const walk = node => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
  }

  const doc = {
    documentElement: new MiniEl('html'),
    body: new MiniEl('body'),
    createElement: tag => {
      const el = new MiniEl(tag)
      if (tag === 'form' || tag === 'div') el._rect = { left: 0, top: 0, right: 340, bottom: 44, width: 340, height: 44 }
      return el
    },
    createElementNS: (_ns, tag) => new MiniEl(tag),
    querySelector: sel => doc.body.querySelector(sel),
    querySelectorAll: sel => doc.body.querySelectorAll(sel),
    addEventListener: (type, fn) => addTo(docListeners, type, fn),
    removeEventListener: (type, fn) => removeFrom(docListeners, type, fn),
    dispatchEvent: ev => {
      const e = ev || {}
      e.defaultPrevented = !!e.defaultPrevented
      e.preventDefault = e.preventDefault || (() => { e.defaultPrevented = true })
      e.stopPropagation = e.stopPropagation || (() => { e._stopped = true })
      const set = docListeners.get(e.type)
      if (set) for (const fn of [...set]) fn(e)
      return !e.defaultPrevented
    },
  }
  doc.documentElement.lang = opts.lang || 'zh-CN'
  doc.documentElement.appendChild(doc.body)

  const win = {
    innerWidth: opts.vw || 1280,
    innerHeight: opts.vh || 900,
    addEventListener: (type, fn) => addTo(winListeners, type, fn),
    removeEventListener: (type, fn) => removeFrom(winListeners, type, fn),
    dispatchEvent: ev => {
      const set = winListeners.get(ev.type)
      if (set) for (const fn of [...set]) fn(ev)
      return true
    },
  }

  const state = {
    fetchCalls: [],
    abortedSignals: 0,
    revokedUrls: [],
    createdUrls: [],
    ffDragActive: false,
  }

  const fakeURL = {
    createObjectURL: f => {
      const u = 'blob:mock-' + (state.createdUrls.length + 1) + '-' + (f && f.name ? f.name : 'file')
      state.createdUrls.push(u)
      return u
    },
    revokeObjectURL: u => { state.revokedUrls.push(u) },
  }

  const fetchMock = async (url, init) => {
    let body = null
    if (init && typeof init.body === 'string') {
      try { body = JSON.parse(init.body) } catch { body = init.body }
    } else if (init) {
      body = init.body
    }
    state.fetchCalls.push({ url, body, headers: (init && init.headers) || {} })
    if (init && init.signal) {
      init.signal.addEventListener('abort', () => { state.abortedSignals++ })
    }
    if (typeof opts.fetchHandler === 'function') {
      return opts.fetchHandler(url, body, init)
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: true, value: true }),
    }
  }

  const ffRowMap = opts.ffRowMap || new Map()
  const rowToPill = opts.rowToPill || new Map()

  const env = new Function(
    'document', 'window', 'fetch', 'AbortController', 'URL', 'Uint8Array', 'btoa',
    'setTimeout', 'clearTimeout', 'requestAnimationFrame',
    'SE_DROP_OVER_ATTR', 'SE_DROP_BAR_ATTR', 'SE_DROP_TOAST_ATTR', 'SE_DROP_ACTIVE_ATTR',
    'SE_FOCUS_FLOAT_ATTR', 'PILL_ATTR', 'FIBRE', 'liveFibres',
    'seFfResolveHost', 'seFfRowMap', 'rowToPill', 'getSeFfDragState',
    `${src}
    return {
      seDropComputeBarRect,
      seDropExtractPayload,
      seDropHasDragPayload,
      seDropComposeText,
      seDropResolveTarget,
      seDropSendPayload,
      seAmbientDropMount,
      seAmbientDropClose,
      seAmbientDropDispose,
    }`
  )(
    doc, win, fetchMock, AbortController, fakeURL, Uint8Array, btoa,
    setTimeout, clearTimeout, fn => { fn(); return 1 },
    'data-se-drop-over', 'data-se-drop-bar', 'data-se-drop-toast', 'data-se-drop-active',
    'data-se-focus-float', 'data-title-pill', { id: 'f-drop' }, () => 1,
    opts.resolveHost || (() => null),
    ffRowMap, rowToPill, () => (state.ffDragActive ? {} : null),
  )

  return {
    doc,
    win,
    state,
    env,
    headerSrc,
    docListenerCount: () => countMap(docListeners),
    winListenerCount: () => countMap(winListeners),
  }
}

test('ambient-drop: AMBIENT-DROP-CORE viewport placement, clamp, and payload extraction on 1280x900 and 584x900', async () => {
  const api = await ambientDropCoreApi()

  // 1) Desktop 1280x900: bar anchors to right of Focus Float capsule with zero overlap
  const anchor = { left: 16, top: 220, right: 104, bottom: 276, width: 88, height: 56 }
  const r1280 = api.seDropComputeBarRect(anchor, { width: 340, height: 46 }, { width: 1280, height: 900 })
  assert.equal(r1280.side, 'right')
  assert.ok(r1280.left >= anchor.right + 6, 'drop bar must sit outside right edge of capsule')
  assert.ok(r1280.left + r1280.width <= 1280 - 8, 'drop bar must clamp inside 1280px viewport')
  assert.ok(r1280.top >= 8 && r1280.top + 46 <= 900 - 8)

  // 2) Narrow 584x900: adapts cleanly with zero overflow and zero overlap
  const r584 = api.seDropComputeBarRect(anchor, { width: 340, height: 46 }, { width: 584, height: 900 })
  assert.ok(r584.left >= anchor.right + 6, 'drop bar on 584px must clear rail/Focus Float')
  assert.ok(r584.left + r584.width <= 584 - 8, 'drop bar must never overflow 584px viewport')
  assert.ok(r584.width >= 260, 'drop bar must stay usable on 584px viewport')

  // 3) Near right edge: flips left without overflowing
  const rightAnchor = { left: 480, top: 200, right: 572, bottom: 256, width: 92, height: 56 }
  const rFlip = api.seDropComputeBarRect(rightAnchor, { width: 340, height: 46 }, { width: 584, height: 900 })
  assert.equal(rFlip.side, 'left')
  assert.ok(rFlip.left >= 8 && rFlip.left + rFlip.width <= rightAnchor.left - 6)

  // 4) Payload extraction: classifies images (including extension fallback), files, and text
  const fakeImg = { name: 'shot.png', type: 'image/png', size: 120 }
  const fakeExtImg = { name: 'cover.webp', type: '', size: 80 }
  const fakeDoc = { name: 'report.md', type: 'text/markdown', size: 40 }
  const dtMixed = {
    types: ['Files', 'text/plain'],
    files: [fakeImg, fakeExtImg, fakeDoc],
    getData: k => (k === 'text/plain' ? 'Check this artifact' : ''),
  }
  const pMixed = api.seDropExtractPayload(dtMixed)
  assert.ok(pMixed)
  assert.equal(pMixed.images.length, 2, 'image/png and .webp must classify as images')
  assert.equal(pMixed.images[1].mediaType, 'image/webp')
  assert.equal(pMixed.files.length, 1, '.md must classify as file')
  assert.equal(pMixed.droppedText, 'Check this artifact')

  // 5) Text-only and empty payloads
  const pText = api.seDropExtractPayload({ types: ['text/plain'], files: [], getData: k => (k === 'text/plain' ? '  hello world  ' : '') })
  assert.ok(pText && pText.droppedText === 'hello world' && pText.images.length === 0 && pText.files.length === 0)
  const pEmpty = api.seDropExtractPayload({ types: [], files: [], getData: () => '' })
  assert.equal(pEmpty, null)

  // 6) Compose final text for single-line, multiline+note, and attachment+note
  assert.equal(api.seDropComposeText({ droppedText: 'hello', images: [], files: [] }, 'hello updated', true), 'hello updated')
  assert.equal(api.seDropComposeText({ droppedText: 'line1\nline2', images: [], files: [] }, 'please review', false), 'please review\n\nline1\nline2')
  assert.equal(api.seDropComposeText({ droppedText: 'line1\nline2', images: [], files: [] }, '', false), 'line1\nline2')
})

test('ambient-drop: Focus Float highlight, 1-line bar, silent image+file /api/bot delivery, scroll preserved, and jump toast', async () => {
  const openSessionCalls = []
  const actions = { openSession: id => openSessionCalls.push(id) }
  const roster = {
    roomsById: { 'room-alpha': { id: 'room-alpha', name: 'Alpha Room', sessionId: 'sess-alpha', sectionId: 'sec-1' } },
    rooms: [{ id: 'room-alpha', name: 'Alpha Room', sessionId: 'sess-alpha', sectionId: 'sec-1' }],
    bots: [],
    sections: [{ id: 'sec-1', name: 'Core' }],
  }

  const ffRowMap = new Map()
  const h = await loadAmbientDropDomHarness({
    vw: 1280,
    vh: 900,
    resolveHost: () => ({ roster, actions }),
    ffRowMap,
    fetchHandler: async (_url, body) => {
      if (body && body.endpoint === 'stage-image') {
        return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, value: { id: 'img-staged-1' } }) }
      }
      if (body && body.endpoint === 'stage-file') {
        return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, value: { id: 'file-staged-1' } }) }
      }
      if (body && body.endpoint === 'send') {
        return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, value: true }) }
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, value: true }) }
    },
  })

  // Active chat scroll container MUST stay untouched
  const chatScroll = h.doc.createElement('div')
  chatScroll.className = 'bt-chat-rows'
  chatScroll.scrollTop = 512
  h.doc.body.appendChild(chatScroll)

  // Focus Float layer with one room capsule + companion pill
  const ffLayer = h.doc.createElement('div')
  ffLayer.setAttribute('data-se-focus-float', 'true')
  const ffBtn = h.doc.createElement('button')
  ffBtn.className = 'bt-row se-ff-row'
  ffBtn.setAttribute('data-room-id', 'room-alpha')
  ffBtn.setAttribute('data-se-ff-row', 'room-alpha')
  ffBtn.setAttribute('title', 'Alpha Room')
  ffBtn._rect = { left: 16, top: 200, right: 72, bottom: 256, width: 56, height: 56 }
  ffLayer.appendChild(ffBtn)
  const ffPill = h.doc.createElement('span')
  ffPill.setAttribute('data-title-pill', '')
  ffPill._rect = { left: 42, top: 194, right: 112, bottom: 214, width: 70, height: 20 }
  ffLayer.appendChild(ffPill)
  ffRowMap.set('room-alpha', { btn: ffBtn, pill: ffPill })
  h.doc.body.appendChild(ffLayer)

  h.env.seAmbientDropMount()

  // 1) Dragover Focus Float capsule highlights both capsule & companion pill
  const dtOver = { types: ['Files'], dropEffect: 'none' }
  const evOver = { type: 'dragover', target: ffBtn, clientX: 40, clientY: 220, dataTransfer: dtOver }
  h.doc.dispatchEvent(evOver)
  assert.equal(evOver.defaultPrevented, true, 'dragover over Focus Float capsule must preventDefault')
  assert.equal(dtOver.dropEffect, 'copy')
  assert.equal(ffBtn.getAttribute('data-se-drop-over'), 'true')
  assert.equal(ffPill.getAttribute('data-se-drop-over'), 'true')

  // 2) Drop image + markdown file opens 1-line bar beside capsule without switching session
  const imgBytes = new Uint8Array([137, 80, 78, 71])
  const docBytes = new Uint8Array([35, 32, 79, 75])
  const dropImg = { name: 'shot.png', type: 'image/png', size: imgBytes.length, arrayBuffer: async () => imgBytes.buffer }
  const dropFile = { name: 'spec.md', type: 'text/markdown', size: docBytes.length, arrayBuffer: async () => docBytes.buffer }
  const evDrop = {
    type: 'drop',
    target: ffBtn,
    clientX: 40,
    clientY: 220,
    dataTransfer: { types: ['Files'], files: [dropImg, dropFile], getData: () => '' },
  }
  h.doc.dispatchEvent(evDrop)
  assert.equal(evDrop.defaultPrevented, true)
  assert.equal(ffBtn.hasAttribute('data-se-drop-over'), false, 'drop must clear hover highlight')
  const bar = h.doc.querySelector('[data-se-drop-bar]')
  assert.ok(bar, 'inline 1-line drop bar must appear after drop')
  assert.ok(bar.textContent.includes('Alpha Room'))
  assert.equal(openSessionCalls.length, 0, 'opening drop bar must NEVER switch active session')
  assert.equal(chatScroll.scrollTop, 512, 'opening drop bar must NEVER alter scroll position')

  // 3) Type plain-language note and submit -> stage-image, stage-file, send(queue) without switching session
  const input = bar.querySelector('input')
  assert.ok(input, 'drop bar must contain 1-line text input')
  input.value = '帮我看下这张图和文档'
  bar.dispatchEvent({ type: 'submit', bubbles: true })
  await new Promise(r => setTimeout(r, 25))

  assert.equal(h.state.fetchCalls.length, 3, 'must stage image, stage file, then send via /api/bot')
  assert.equal(h.state.fetchCalls[0].url, '/api/bot')
  assert.equal(h.state.fetchCalls[0].body.endpoint, 'stage-image')
  assert.equal(h.state.fetchCalls[0].body.payload.mediaType, 'image/png')
  assert.equal(h.state.fetchCalls[0].body.payload.name, 'shot.png')
  assert.equal(h.state.fetchCalls[1].body.endpoint, 'stage-file')
  assert.equal(h.state.fetchCalls[1].body.payload.name, 'spec.md')
  assert.equal(h.state.fetchCalls[2].body.endpoint, 'send')
  assert.equal(h.state.fetchCalls[2].body.payload.sessionId, 'sess-alpha')
  assert.equal(h.state.fetchCalls[2].body.payload.text, '帮我看下这张图和文档')
  assert.equal(h.state.fetchCalls[2].body.payload.mode, 'queue')
  assert.deepEqual(h.state.fetchCalls[2].body.payload.images, ['img-staged-1'])
  assert.deepEqual(h.state.fetchCalls[2].body.payload.files, ['file-staged-1'])
  assert.equal(openSessionCalls.length, 0, 'silent send must NOT switch active session')
  assert.equal(chatScroll.scrollTop, 512, 'silent send must NOT disturb scroll position')
  assert.equal(h.doc.querySelector('[data-se-drop-bar]'), null, 'bar must close after send')
  assert.ok(h.state.revokedUrls.length >= 1, 'preview object URL must be revoked on close')

  // 4) Confirmation toast shows target room and Jump button switches session on click
  const toast = h.doc.querySelector('[data-se-drop-toast]')
  assert.ok(toast, 'top confirmation toast must appear after delivery')
  assert.ok(toast.textContent.includes('已投递至 Alpha Room'))
  assert.ok(toast.textContent.includes('跳转'))
  const jumpBtn = toast.querySelector('[data-se-drop-jump]')
  assert.ok(jumpBtn)
  jumpBtn.dispatchEvent({ type: 'click', bubbles: true })
  assert.deepEqual(openSessionCalls, ['room-alpha'], 'clicking Jump must open target room')
  assert.equal(h.doc.querySelector('[data-se-drop-toast]'), null, 'clicking Jump must dismiss toast')

  h.env.seAmbientDropDispose()
  assert.equal(h.docListenerCount(), 0, 'dispose must unbind all document listeners')
  assert.equal(h.winListenerCount(), 0, 'dispose must unbind all window listeners')
})

test('ambient-drop: collapsed section pill & rail row text drop, Esc/outside-click cancel, and zero-trace dispose', async () => {
  const openSessionCalls = []
  const actions = { openSession: id => openSessionCalls.push(id) }
  const roster = {
    roomsById: {
      'room-1': { id: 'room-1', name: 'Room One', sessionId: 'room-1', sectionId: 'sec-a' },
      'room-2': { id: 'room-2', name: 'Room Two', sessionId: 'room-2', sectionId: 'sec-a' },
    },
    byId: { 'bot-dm': { id: 'bot-dm', name: 'Helper Bot', sessionId: 'sess-dm', sectionId: 'sec-a' } },
    rooms: [
      { id: 'room-1', name: 'Room One', sessionId: 'room-1', sectionId: 'sec-a' },
      { id: 'room-2', name: 'Room Two', sessionId: 'room-2', sectionId: 'sec-a' },
    ],
    bots: [{ id: 'bot-dm', name: 'Helper Bot', sessionId: 'sess-dm', sectionId: 'sec-a' }],
    sections: [{ id: 'sec-a', name: 'Work' }],
  }

  const h = await loadAmbientDropDomHarness({
    vw: 584,
    vh: 900,
    resolveHost: () => ({ roster, actions }),
  })

  // Collapsed sidebar structure: section pill + rail bot row
  const leftcol = h.doc.createElement('div')
  leftcol.className = 'bt-leftcol'
  const side = h.doc.createElement('div')
  side.className = 'bt-side bt-rail'
  const sec = h.doc.createElement('div')
  sec.className = 'bt-rail-sec'
  sec.setAttribute('data-sec-id', 'sec-a')
  const secDiv = h.doc.createElement('div')
  secDiv.className = 'bt-rail-sec-div'
  secDiv.setAttribute('data-sec-id', 'sec-a')
  secDiv.setAttribute('title', 'Work')
  const secPill = h.doc.createElement('span')
  secPill.className = 'bt-rail-sec-pill'
  secPill._rect = { left: 10, top: 80, right: 86, bottom: 104, width: 76, height: 24 }
  secDiv.appendChild(secPill)
  sec.appendChild(secDiv)
  side.appendChild(sec)

  const botRow = h.doc.createElement('button')
  botRow.className = 'bt-row'
  botRow.setAttribute('data-bot-id', 'bot-dm')
  botRow.setAttribute('title', 'Helper Bot')
  botRow._rect = { left: 16, top: 130, right: 72, bottom: 186, width: 56, height: 56 }
  side.appendChild(botRow)
  leftcol.appendChild(side)
  h.doc.body.appendChild(leftcol)

  h.env.seAmbientDropMount()

  // 1) Drop text onto collapsed section pill -> shows target selector for section rooms & sends on Enter
  h.doc.dispatchEvent({
    type: 'drop',
    target: secPill,
    clientX: 40,
    clientY: 92,
    dataTransfer: { types: ['text/plain'], files: [], getData: k => (k === 'text/plain' ? 'Quick status ping' : '') },
  })
  const bar1 = h.doc.querySelector('[data-se-drop-bar]')
  assert.ok(bar1, 'section pill drop must open inline bar')
  const select = bar1.querySelector('select')
  assert.ok(select, 'multi-room section pill drop should offer target room selector')
  select.value = 'room-2'
  select.dispatchEvent({ type: 'change', bubbles: true })
  const inp1 = bar1.querySelector('input')
  assert.equal(inp1.value, 'Quick status ping', 'short single-line text should prefill for instant Enter send')
  bar1.dispatchEvent({ type: 'submit', bubbles: true })
  await new Promise(r => setTimeout(r, 20))
  assert.equal(h.state.fetchCalls.length, 1)
  assert.equal(h.state.fetchCalls[0].body.endpoint, 'send')
  assert.equal(h.state.fetchCalls[0].body.payload.sessionId, 'room-2')
  assert.equal(h.state.fetchCalls[0].body.payload.text, 'Quick status ping')
  assert.equal(openSessionCalls.length, 0)

  // 2) Drop onto rail bot row, then press Escape -> cancels with zero extra API calls
  h.doc.dispatchEvent({
    type: 'drop',
    target: botRow,
    clientX: 40,
    clientY: 150,
    dataTransfer: { types: ['text/plain'], files: [], getData: k => (k === 'text/plain' ? 'Cancel me' : '') },
  })
  assert.ok(h.doc.querySelector('[data-se-drop-bar]'))
  h.doc.dispatchEvent({ type: 'keydown', key: 'Escape' })
  assert.equal(h.doc.querySelector('[data-se-drop-bar]'), null, 'Escape must cancel and remove drop bar')
  assert.equal(h.state.fetchCalls.length, 1, 'Escape must not send anything')

  // 3) Re-open and click blank area -> outside pointerdown cancels cleanly
  h.doc.dispatchEvent({
    type: 'drop',
    target: botRow,
    clientX: 40,
    clientY: 150,
    dataTransfer: { types: ['text/plain'], files: [], getData: k => (k === 'text/plain' ? 'Cancel outside' : '') },
  })
  assert.ok(h.doc.querySelector('[data-se-drop-bar]'))
  const blank = h.doc.createElement('div')
  h.doc.body.appendChild(blank)
  h.doc.dispatchEvent({ type: 'pointerdown', target: blank })
  assert.equal(h.doc.querySelector('[data-se-drop-bar]'), null, 'outside click must cancel and remove drop bar')
  assert.equal(h.state.fetchCalls.length, 1)

  // 4) Dispose clears active bar, toast, hover marks, and ALL listeners
  h.doc.dispatchEvent({
    type: 'dragover',
    target: botRow,
    clientX: 40,
    clientY: 150,
    dataTransfer: { types: ['text/plain'], dropEffect: 'none' },
  })
  assert.equal(botRow.getAttribute('data-se-drop-over'), 'true')
  h.env.seAmbientDropDispose()
  assert.equal(botRow.hasAttribute('data-se-drop-over'), false, 'dispose must clear drop-over highlight')
  assert.equal(h.doc.querySelector('[data-se-drop-bar]'), null)
  assert.equal(h.doc.querySelector('[data-se-drop-toast]'), null)
  assert.equal(h.docListenerCount(), 0)
  assert.equal(h.winListenerCount(), 0)

  // 5) recIsOwnMutation recognizes ambient-drop attributes
  assert.ok(
    h.headerSrc.includes('SE_DROP_OVER_ATTR') &&
    h.headerSrc.includes('SE_DROP_BAR_ATTR') &&
    h.headerSrc.includes('SE_DROP_TOAST_ATTR')
  )
})

test('ambient-drop: ignores non-target drags, respects Focus Float vertical drag, and keeps draft on /api/bot error', async () => {
  const h = await loadAmbientDropDomHarness({
    vw: 1280,
    vh: 900,
    resolveHost: () => ({
      roster: {
        roomsById: { 'room-err': { id: 'room-err', name: 'Err Room', sessionId: 'room-err' } },
        rooms: [{ id: 'room-err', name: 'Err Room', sessionId: 'room-err' }],
        bots: [],
      },
      actions: { openSession: () => {} },
    }),
    fetchHandler: async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ ok: false, error: { code: 'bot/refused', message: 'Host busy' } }),
    }),
  })

  const chatArea = h.doc.createElement('div')
  chatArea.className = 'bt-chat-rows'
  h.doc.body.appendChild(chatArea)

  const ffLayer = h.doc.createElement('div')
  ffLayer.setAttribute('data-se-focus-float', 'true')
  const ffBtn = h.doc.createElement('button')
  ffBtn.className = 'bt-row se-ff-row'
  ffBtn.setAttribute('data-room-id', 'room-err')
  ffBtn.setAttribute('title', 'Err Room')
  ffLayer.appendChild(ffBtn)
  h.doc.body.appendChild(ffLayer)

  h.env.seAmbientDropMount()

  // 1) Drag over non-capsule chat area must not preventDefault
  const evChat = { type: 'dragover', target: chatArea, clientX: 500, clientY: 400, dataTransfer: { types: ['Files'], dropEffect: 'none' } }
  h.doc.dispatchEvent(evChat)
  assert.equal(evChat.defaultPrevented, false)

  // 2) Active Focus Float vertical drag handle disables drop target highlight
  h.state.ffDragActive = true
  const evBusy = { type: 'dragover', target: ffBtn, clientX: 40, clientY: 160, dataTransfer: { types: ['Files'], dropEffect: 'none' } }
  h.doc.dispatchEvent(evBusy)
  assert.equal(evBusy.defaultPrevented, false)
  assert.equal(ffBtn.hasAttribute('data-se-drop-over'), false)
  h.state.ffDragActive = false

  // 3) Failed /api/bot send keeps bar open with visible error and preserves input text
  h.doc.dispatchEvent({
    type: 'drop',
    target: ffBtn,
    clientX: 40,
    clientY: 160,
    dataTransfer: { types: ['text/plain'], files: [], getData: k => (k === 'text/plain' ? 'Retry draft' : '') },
  })
  const bar = h.doc.querySelector('[data-se-drop-bar]')
  assert.ok(bar)
  bar.dispatchEvent({ type: 'submit', bubbles: true })
  await new Promise(r => setTimeout(r, 20))
  const barAfter = h.doc.querySelector('[data-se-drop-bar]')
  assert.ok(barAfter, 'bar must remain open when /api/bot returns ok:false')
  assert.ok(barAfter.textContent.includes('Host busy'), 'error message must be shown inline')
  assert.equal(barAfter.querySelector('input').value, 'Retry draft', 'draft text must be preserved on error')
  assert.equal(barAfter.querySelector('input').disabled, false, 'input must re-enable for retry')

  h.env.seAmbientDropDispose()
})
