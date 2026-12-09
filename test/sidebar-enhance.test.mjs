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
