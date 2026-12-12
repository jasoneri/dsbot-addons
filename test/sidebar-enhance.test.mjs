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

test('settings-sync: seSettingMigrateLocal pushes server schema keys accepted by host PUT', async t => {
  const syncSrc = await readFile(new URL('../src/client/sidebar-enhance/71-settings-sync.js', import.meta.url), 'utf8')
  const dir = await mkdtemp(join(tmpdir(), 'se-migrate-sync-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const dataPath = join(dir, 'section-colors.json')
  const settingsPath = join(dir, 'settings.json')
  const registrations = []
  const ctx = {
    effect(fn) { return fn() },
    connection: { fetch: { register(r) { registrations.push(r); return () => {} } } },
  }
  apply(ctx, { dataPath, settingsPath })
  const handler = registrations[1].fetch
  const statuses = []
  const localMap = new Map([
    ['dsh-sidebar-enhance:focus-float-enabled', '1'],
    ['dsh-sidebar-enhance:focus-float-y', '200'],
    ['dsh-sidebar-enhance:focus-float-height', '70'],
    ['dsh-sidebar-enhance:suppress-collapsed-unread', '0'],
    ['dsh-sidebar-enhance:menu-sec-cap', '4'],
    ['dsh-sidebar-rank:enabled', '1'],
  ])
  const win = {
    localStorage: {
      getItem: k => (localMap.has(k) ? localMap.get(k) : null),
      setItem: (k, v) => { localMap.set(k, String(v)) },
    },
    dispatchEvent() {},
  }
  const fetchMock = async (url, opts = {}) => {
    const req = new Request(`http://dsbot.test${url}`, opts)
    const res = await handler(req)
    statuses.push({ method: opts.method || 'GET', status: res.status })
    return res
  }
  const api = new Function(
    'window',
    'fetch',
    'AbortController',
    'CustomEvent',
    'setTimeout',
    'clearTimeout',
    `${syncSrc}\nreturn { seSettingServerLoad, waitPush: () => seSettingPushChain };`,
  )(win, fetchMock, AbortController, function CustomEvent(type, init) { this.type = type; this.detail = init?.detail }, () => 0, () => {})

  const loaded = await api.seSettingServerLoad()
  assert.equal(loaded, true)
  await api.waitPush()

  const puts = statuses.filter(s => s.method === 'PUT')
  assert.equal(puts.length, 6, `expected 6 migration PUTs, got ${puts.length}`)
  assert.deepEqual(puts.filter(s => s.status !== 200), [], `all migration PUTs must return 200, got ${JSON.stringify(puts)}`)

  const finalGet = await (await handler(new Request('http://dsbot.test/api/dsbot-sidebar-enhance/settings'))).json()
  assert.equal(finalGet.ok, true)
  assert.deepEqual(finalGet.settings, {
    'focus-float-enabled': true,
    'focus-float-y': 90,
    'focus-float-height': 70,
    'suppress-collapsed-unread': false,
    'menu-sec-cap': 4,
    'rank-enabled': true,
  })

  // Second load must be a no-op (zero extra migration PUTs once persisted).
  const beforeSecond = statuses.length
  assert.equal(await api.seSettingServerLoad(), true)
  await api.waitPush()
  const secondPuts = statuses.slice(beforeSecond).filter(s => s.method === 'PUT')
  assert.equal(secondPuts.length, 0, 'second load after migration must send 0 PUTs')
})
