import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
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
} from '../lib/components/todolist/index.js'
import {
  DEFAULT_SCOPE,
  loadJson,
  migrateLegacyFile,
  ScopedStores,
} from '../lib/components/todolist/store.js'
import {
  closeDb,
  DB_SCHEMA_VERSION,
  openDb,
  resolveDbPath,
} from '../lib/components/todolist/db.js'
import {
  buildCaptureWindow,
  collapseProcessChatter,
  normalizeMessages,
} from '../lib/components/todolist/summary-context.js'
import {
  extractJson,
  validateAnswer,
} from '../lib/components/todolist/summary-validator.js'
import {
  pickReasoningEffort,
  resolveCandidates,
} from '../lib/components/todolist/summary-llm.js'
import { COMPONENT_KEYS } from '../lib/components-store.js'

const manifest = JSON.parse(await readFile(
  new URL('../package.json', import.meta.url), 'utf8',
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

function registerPlugin(config, { llm = null, botResponses = null } = {}) {
  const registrations = []
  const disposers = []
  const ctx = {
    effect(effect) {
      const dispose = effect()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    get(service) {
      if (service === 'llm') return llm
      return undefined
    },
    connection: {
      fetch: {
        register(route) {
          registrations.push(route)
          return () => {}
        },
      },
      createPeer() {
        return { async dispose() {} }
      },
      createSharedFetchHandler() {
        return {
          requestBodyMode() { return 'buffered' },
          async fetch(request) {
            const { endpoint, payload } = await request.json()
            if (typeof botResponses === 'function') {
              const value = await botResponses(endpoint, payload)
              return new Response(JSON.stringify({ ok: true, value }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            }
            return new Response(JSON.stringify({ ok: false, error: { message: `unexpected ${endpoint}` } }), {
              status: 500,
              headers: { 'content-type': 'application/json' },
            })
          },
        }
      },
    },
  }
  apply(ctx, config)
  assert.equal(registrations.length, 3)
  assert.deepEqual(registrations.map(r => r.path), [...ROUTES])
  assert.deepEqual(registrations[0].methods, ['GET', 'PUT'])
  assert.deepEqual(registrations[1].methods, ['POST'])
  assert.deepEqual(registrations[2].methods, ['POST'])
  return {
    todos: registrations[0].fetch,
    capture: registrations[1].fetch,
    resumeMark: registrations[2].fetch,
    dispose() { for (const fn of disposers) fn() },
  }
}

function todosRequest(method, scope, body, extraQuery = '') {
  const url = new URL('http://dsbot.test/api/dsbot-todolist/todos')
  if (scope !== undefined) url.searchParams.set('scope', scope)
  if (extraQuery) {
    for (const [k, v] of new URLSearchParams(extraQuery)) url.searchParams.set(k, v)
  }
  return new Request(url, {
    method,
    ...(body === undefined ? {} : {
      headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
      body: JSON.stringify(body),
    }),
  })
}

function postRoute(path, scope, body = {}) {
  const url = new URL(`http://dsbot.test${path}`)
  if (scope !== undefined) url.searchParams.set('scope', scope)
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', [ACTOR_HEADER]: 'user' },
    body: JSON.stringify(body),
  })
}

function makeMockLlm(replies, { contextWindow = 32768, efforts = [{ id: 'off' }, { id: 'low' }] } = {}) {
  let calls = 0
  const seenOptions = []
  return {
    get calls() { return calls },
    seenOptions,
    listProviders() { return [{ id: 'magpie', name: 'Magpie' }] },
    async resolveModelInfo() {
      return {
        context: { window: contextWindow },
        defaultMaxTokens: 8192,
        reasoning: { efforts },
      }
    },
    async *stream(options) {
      seenOptions.push(options)
      const next = replies[Math.min(calls, replies.length - 1)]
      calls += 1
      const text = typeof next === 'function' ? next(options, calls) : next
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
}

test('todolist is a component of the unified dsbot-addons package', () => {
  assert.equal(manifest.name, 'dsbot-addons')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.license, 'Apache-2.0')
  assert.ok(COMPONENT_KEYS.includes('todolist'))
  assert.equal(name, 'dsbot-todolist')
  assert.deepEqual(ROUTES, [
    '/api/dsbot-todolist/todos',
    '/api/dsbot-todolist/capture',
    '/api/dsbot-todolist/resume-mark',
  ])
})

test('todolist ScopedStores isolate scope state in SQLite and migrate legacy scopes/*.json once', async t => {
  const directory = await temporaryDirectory(t)
  const dataPath = join(directory, 'todos.json')
  const scopesDir = join(directory, 'scopes')
  await mkdir(scopesDir, { recursive: true })
  await writeFile(
    join(scopesDir, 'migrated-room.json'),
    `${JSON.stringify({ rev: 3, items: [todo('m-1', 'Migrated item')] })}\n`,
    'utf8',
  )

  const stores = new ScopedStores(dataPath)
  const [first, sameFirst] = await Promise.all([stores.ensure(), stores.ensure()])
  t.after(() => stores.close())
  assert.equal(first, sameFirst)
  assert.equal(stores.peek(), first)

  const migrated = first.read('migrated-room')
  assert.equal(migrated.rev, 3)
  assert.deepEqual(migrated.items.map(item => item.text), ['Migrated item'])
  const entries = await readdir(directory)
  assert.ok(entries.some(entry => entry.startsWith('scopes.json-backup-')), 'scopes/ should be archived')

  await first.mutate('session-one', rev => ({ rev: rev + 1, items: [todo('one', 'First scope')] }))
  await first.mutate('session-two', rev => ({ rev: rev + 1, items: [todo('two', 'Second scope'), todo('three', 'Second again')] }))
  await first.flushNow()

  assert.equal(first.read('session-one').rev, 1)
  assert.equal(first.read('session-one').items.length, 1)
  assert.equal(first.read('session-two').rev, 1)
  assert.equal(first.read('session-two').items.length, 2)
  assert.throws(() => first.read('../outside'), /scope/)

  const db = await openDb(resolveDbPath({ dataPath }))
  t.after(() => closeDb(db))
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, DB_SCHEMA_VERSION)
  assert.equal(String(db.prepare('PRAGMA journal_mode').get().journal_mode).toLowerCase(), 'wal')
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
})

test('todolist Store CAS serializes writes and rejects stale revisions', async t => {
  const directory = await temporaryDirectory(t)
  const stores = new ScopedStores(join(directory, 'todos.json'))
  const db = await stores.ensure()
  t.after(() => stores.close())

  const first = await db.mutate('cas', (rev, items) => rev === 0 && items.length === 0
    ? { rev: rev + 1, items: [todo()] }
    : null)
  assert.equal(first.applied, true)
  const stale = await db.mutate('cas', () => null)
  assert.equal(stale.applied, false)
  assert.equal(stale.rev, 1)
  assert.equal(db.read('cas').rev, 1)

  const second = await db.mutate('cas', (rev, items) => ({ rev: rev + 1, items: [...items, todo('todo-2')] }))
  assert.equal(second.rev, 2)
  await db.flushNow()
  assert.equal(db.read('cas').items.length, 2)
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
  const { todos, dispose } = registerPlugin({ dataPath: join(directory, 'todos.json') })
  t.after(dispose)

  const initial = await todos(todosRequest('GET'))
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), { ok: true, scope: DEFAULT_SCOPE, rev: 0, items: [] })

  const saved = await todos(todosRequest('PUT', undefined, { rev: 0, items: [todo()] }))
  assert.equal(saved.status, 200)
  const savedBody = await saved.json()
  assert.equal(savedBody.ok, true)
  assert.equal(savedBody.rev, 1)
  assert.equal(savedBody.scope, 'global')
  assert.deepEqual(Object.keys(savedBody.items[0]), [
    'id', 'text', 'done', 'order', 'actor', 'source', 'createdAt', 'updatedAt',
  ])

  const stale = await todos(todosRequest('PUT', undefined, { rev: 0, items: [todo('other')] }))
  assert.equal(stale.status, 409)
  assert.equal((await stale.json()).error.code, 'dsbot-todolist/stale-rev')

  const scoped = await todos(todosRequest('PUT', 'session-a', { rev: 0, items: [todo('scoped')] }))
  assert.equal(scoped.status, 200)
  assert.equal((await scoped.json()).scope, 'session-a')

  const global = await (await todos(todosRequest('GET'))).json()
  assert.equal(global.items.length, 1)
  const other = await (await todos(todosRequest('GET', 'session-b'))).json()
  assert.deepEqual(other, { ok: true, scope: 'session-b', rev: 0, items: [] })

  const invalidScope = await todos(todosRequest('GET', '../invalid'))
  assert.equal(invalidScope.status, 400)
  assert.equal((await invalidScope.json()).error.code, 'dsbot-todolist/scope-invalid')
  assert.equal(resolveScope(todosRequest('GET')), 'global')
})

test('todolist summary-context folds short bot chatter and passes 0-user autonomous rooms', () => {
  const raw = [
    { id: 'm1', seq: 1, kind: 'bot', who: 'bot-lead', name: 'bot-lead', text: '任务：请把登录刷新接口的 401 重试补上并跑完回归测试，不要改动现有 cookie 契约。' },
    { id: 'm2', seq: 2, kind: 'bot', who: 'bot-worker', name: 'bot-worker', text: '收到，先看代码' },
    { id: 'm3', seq: 3, kind: 'bot', who: 'bot-worker', name: 'bot-worker', text: '正在读 auth.js' },
    { id: 'm4', seq: 4, kind: 'bot', who: 'bot-worker', name: 'bot-worker', text: '再看一眼调用处' },
    { id: 'm5', seq: 5, kind: 'bot', who: 'bot-worker', name: 'bot-worker', text: '准备改写' },
    { id: 'm6', seq: 6, kind: 'bot', who: 'bot-worker', name: 'bot-worker', text: '登录刷新接口 401 重试已修好并通过测试，目前卡在是否允许并发刷新合并，请用户二选一拍板。' },
  ]
  const normalized = normalizeMessages(raw)
  const folded = collapseProcessChatter(normalized)
  assert.ok(folded.some(m => m.kind === 'folded'), 'short keyword-free chatter run should fold')

  const win = buildCaptureWindow({ messages: raw, room: { name: '认证修复', notice: '只修刷新链路' }, watermark: null })
  assert.equal(win.gate.ok, true, '0-user bot-only room must pass gate')
  assert.ok(win.fresh.length >= 2)
})

test('todolist summary-validator allows plain-language paraphrase when evidence_quote is grounded, rejects hallucinations and process openers', () => {
  const numbered = [
    { turn: 1, id: 'm1', seq: 10, name: 'bot-worker', text: 'client.js v7 搜索框过滤改好了，中文输入法不再丢字，已跑完回归。' },
  ]
  const good = validateAnswer({
    status: 'found',
    state: 'completed',
    evidence_ids: ['M1'],
    evidence_quote: '搜索框过滤改好了，中文输入法不再丢字',
    not_superseded: true,
    todo_text: '搜索框即时过滤修复中文输入法丢字',
    snapshot: {
      goal: '修复搜索框中文输入法丢字',
      currentState: '已完成修复并通过回归',
      completed: ['修复中文输入法丢字'],
      blocker: '',
      nextAction: '',
      constraints: [],
      artifacts: ['src/client/todolist/'],
    },
    reason: '已交付完成',
  }, { numbered, existingTodos: [] })
  assert.equal(good.status, 'ok')

  const hallucinated = validateAnswer({
    status: 'found',
    state: 'pending_decision',
    evidence_ids: ['M1'],
    evidence_quote: '这里是一段完全捏造的原文',
    not_superseded: true,
    todo_text: '搜索框方案待拍板',
    snapshot: { nextAction: '请用户确认方案' },
  }, { numbered, existingTodos: [] })
  assert.equal(hallucinated.status, 'invalid')

  const processOpener = validateAnswer({
    status: 'found',
    state: 'completed',
    evidence_ids: ['M1'],
    evidence_quote: '搜索框过滤改好了，中文输入法不再丢字',
    not_superseded: true,
    todo_text: '验收通过，回归测试全部跑完',
    snapshot: {},
  }, { numbered, existingTodos: [] })
  assert.equal(processOpener.status, 'invalid')

  assert.equal(extractJson('```json\n{"status":"none","reason":"无"}\n```').ok, true)
})

test('todolist summary-llm falls back from local admin provider to defaultModel and picks lowest reasoning effort', () => {
  const candidates = resolveCandidates({
    adminBot: { id: 'b1', name: 'bot-lead', appliedModel: 'local-claude-code/default' },
    state: {
      defaultModel: 'magpie/group/auto-deepseek-v4-1-flash-cost',
      models: [{ ref: 'magpie/group/glm-chat' }],
    },
  })
  assert.equal(candidates[0].provider, 'magpie')
  assert.equal(candidates[0].model, 'group/auto-deepseek-v4-1-flash-cost')
  assert.equal(pickReasoningEffort({ reasoning: { efforts: [{ id: 'low' }, { id: 'off' }] } }), 'off')
})

test('todolist POST /capture runs 1-shot repair, persists a pending snapshot, advances watermark, and /resume-mark tracks resumes', async t => {
  const directory = await temporaryDirectory(t)
  const roomState = {
    rooms: [{ id: 'room-1', name: '发布准备', admin: 'bot-lead', members: ['bot-lead', 'bot-worker'], notice: '发布前检查' }],
    bots: [
      { id: 'bot-lead', name: 'bot-lead', appliedModel: 'magpie/deepseek-flash' },
      { id: 'bot-worker', name: 'bot-worker', appliedModel: 'magpie/deepseek-flash' },
    ],
    defaultModel: 'magpie/deepseek-flash',
    models: [{ ref: 'magpie/deepseek-flash' }],
  }
  const roomChatItems = [
    { id: 'msg-1', seq: 101, kind: 'bot', botId: 'bot-worker', name: 'bot-worker', text: '发布脚本和回滚检查已全部备妥并通过自测，本地干跑输出和校验脚本全部通过，远端仓库仍保持零写入状态。' },
    { id: 'msg-2', seq: 102, kind: 'bot', botId: 'bot-lead', name: 'bot-lead', text: '复核全部通过，脚本和版本号核对一致。目前唯一卡点是等用户对发布顺序做选择，回复编号后立刻执行并回读远端证据。' },
  ]
  const llm = makeMockLlm([
    // Pass 1: invalid process-word opener triggers bounded 1-shot repair
    JSON.stringify({
      status: 'found',
      state: 'pending_decision',
      evidence_ids: ['M2'],
      evidence_quote: '唯一卡点是等用户对发布顺序做选择',
      not_superseded: true,
      todo_text: '验收通过，请拍板',
      snapshot: { nextAction: '回复编号' },
      reason: '需要拍板',
    }),
    // Pass 2: repaired valid answer
    JSON.stringify({
      status: 'found',
      state: 'pending_decision',
      evidence_ids: ['M2'],
      evidence_quote: '唯一卡点是等用户对发布顺序做选择',
      not_superseded: true,
      todo_text: '发布顺序待用户选择\n回复编号后继续执行',
      snapshot: {
        goal: '完成发布并回读验证',
        currentState: '发布脚本与回滚检查已复核通过，等待人工选择发布顺序',
        completed: ['发布脚本与回滚检查自测通过'],
        blocker: '等待用户对发布顺序做选择',
        nextAction: '用户回复选定编号后执行发布脚本',
        constraints: ['未确认前保持远端零写入'],
        artifacts: ['release-prep.sh'],
      },
      reason: '待用户拍板',
    }),
  ])

  const { todos, capture, resumeMark, dispose } = registerPlugin(
    { dataPath: join(directory, 'todos.json') },
    {
      llm,
      botResponses(endpoint) {
        if (endpoint === 'state') return roomState
        if (endpoint === 'room-chat') return { roomId: 'room-1', items: roomChatItems, cursor: null }
        throw new Error(`unexpected ${endpoint}`)
      },
    },
  )
  t.after(dispose)

  const capRes = await capture(postRoute('/api/dsbot-todolist/capture', 'room-1', {}))
  assert.equal(capRes.status, 200)
  const capBody = await capRes.json()
  assert.equal(capBody.ok, true)
  assert.equal(capBody.status, 'added')
  assert.equal(llm.calls, 2, 'should repair once after Pass 1 validation failure')
  assert.equal(capBody.addedItem.done, false, 'pending_decision must land undone')
  assert.equal(capBody.items.length, 1)

  const withCtx = await (await todos(todosRequest('GET', 'room-1', undefined, 'withContext=1'))).json()
  assert.equal(withCtx.items.length, 1)
  const id = withCtx.items[0].id
  assert.equal(withCtx.contexts[id].meta.kind, 'pending_decision')
  assert.equal(withCtx.contexts[id].blocker, '等待用户对发布顺序做选择')

  const rmRes = await resumeMark(postRoute('/api/dsbot-todolist/resume-mark', 'room-1', { id, requestId: 'tdl-req-1' }))
  assert.equal(rmRes.status, 200)
  const rmBody = await rmRes.json()
  assert.equal(rmBody.meta.resumeCount, 1)
  assert.equal((await (await todos(todosRequest('GET', 'room-1'))).json()).rev, capBody.rev, 'resume-mark must not bump rev')

  // Second capture with no new messages past watermark is skipped
  const secondCap = await (await capture(postRoute('/api/dsbot-todolist/capture', 'room-1', {}))).json()
  assert.equal(secondCap.status, 'no-progress')
})

// ---- receipt card (UX-1) -------------------------------------------------

const clientBundleUrl = new URL('../lib/client.js', import.meta.url)
const RECEIPT_CORE_START = '// >>> TDL-RECEIPT-CORE'
const RECEIPT_CORE_END = '// <<< TDL-RECEIPT-CORE'

let receiptCorePromise = null
async function loadReceiptCore() {
  if (!receiptCorePromise) {
    receiptCorePromise = (async () => {
      const source = await readFile(clientBundleUrl, 'utf8')
      const start = source.indexOf(RECEIPT_CORE_START)
      const end = source.indexOf(RECEIPT_CORE_END)
      assert.notEqual(start, -1, 'TDL-RECEIPT-CORE start marker must exist')
      assert.notEqual(end, -1, 'TDL-RECEIPT-CORE end marker must exist')
      assert.equal(source.indexOf(RECEIPT_CORE_START, start + 1), -1, 'start marker must be unique')
      assert.equal(source.indexOf(RECEIPT_CORE_END, end + 1), -1, 'end marker must be unique')
      assert.ok(end > start, 'receipt core markers must be ordered')
      const core = source.slice(start + RECEIPT_CORE_START.length, end)
      return new Function(`${core}\nreturn { tdlReceiptBadge, tdlReceiptCard, tdlReceiptBuild, tdlReceiptUpdate }`)()
    })()
  }
  return receiptCorePromise
}

// Minimal element factory for building and inspecting the compact receipt card.
function fakeDocument() {
  function node(tag) {
    return {
      tagName: String(tag).toUpperCase(),
      children: [],
      attributes: new Map(),
      listeners: new Map(),
      textContent: '',
      className: '',
      type: '',
      disabled: false,
      appendChild(child) { this.children.push(child); return child },
      setAttribute(name, value) { this.attributes.set(String(name), String(value)) },
      getAttribute(name) {
        const key = String(name)
        return this.attributes.has(key) ? this.attributes.get(key) : null
      },
      hasAttribute(name) { return this.attributes.has(String(name)) },
      removeAttribute(name) { this.attributes.delete(String(name)) },
      addEventListener(type, listener) {
        const list = this.listeners.get(type) || []
        list.push(listener)
        this.listeners.set(type, list)
      },
    }
  }
  return { createElement: tag => node(tag) }
}

const clip50 = value => [...String(value == null ? '' : value).trim()].slice(0, MAX_TEXT).join('')

function collectNodes(root, out = []) {
  for (const child of root.children || []) {
    out.push(child)
    collectNodes(child, out)
  }
  return out
}

test('todolist receipt: three plain-language lines stay filled and free of implementation words', async () => {
  const receipt = await loadReceiptCore()
  const item = { id: 'i-1', text: '发布脚本已备妥' }
  const scenarios = [
    { name: 'hand-written', context: null, stuck: '还没记下现场', ask: '改一句' },
    {
      name: 'pending decision with next step',
      context: { nextAction: '用户回复编号后执行', meta: { kind: 'pending_decision' } },
      stuck: '用户回复编号后执行',
      ask: '推进',
    },
    { name: 'breakpoint without next step', context: { nextAction: '', meta: { kind: 'in_progress' } }, stuck: '▸ 断点', ask: '改一句' },
    { name: 'completed milestone', context: { meta: { kind: 'completed' } }, stuck: '✓ 已闭环', ask: '改一句' },
    { name: 'plain snapshot', context: { meta: {} }, stuck: '◇ 快照', ask: '改一句' },
  ]
  for (const scenario of scenarios) {
    const card = receipt.tdlReceiptCard(item, scenario.context, clip50)
    for (const [line, value] of [['原话', card.text], ['卡在哪', card.stuck], ['要你点什么', card.ask]]) {
      assert.ok(value && value.length > 0, `${scenario.name}: ${line} must not be empty`)
    }
    const visible = `${card.text} | ${card.stuck} | ${card.ask}`
    assert.doesNotMatch(visible, /rev|context|meta|kind|snapshot/i, `${scenario.name}: implementation word leaked`)
    assert.equal(card.stuck, scenario.stuck, `${scenario.name}: stuck line`)
    assert.equal(card.ask, scenario.ask, `${scenario.name}: recommendation`)
  }
  const doneWithNext = receipt.tdlReceiptCard(
    { id: 'i-9', text: '已经收尾的活', done: true },
    { nextAction: '回到群里继续', meta: { kind: 'in_progress' } },
    clip50,
  )
  assert.equal(doneWithNext.ask, '改一句', 'done items must not suggest 推进')
  const long = receipt.tdlReceiptCard({ id: 'i-2', text: '长'.repeat(60) }, null, clip50)
  assert.equal([...long.text].length, MAX_TEXT, 'long original words must clip to the 50-code-point cap')
  const trimmed = receipt.tdlReceiptCard({ id: 'i-3', text: '  一句原话  ' }, null, clip50)
  assert.equal(trimmed.text, '一句原话')
})

test('todolist receipt: expanded card renders only the three compact lines with zero zombie or duplicate buttons', async () => {
  const receipt = await loadReceiptCore()
  const plain = receipt.tdlReceiptBuild(fakeDocument(), { id: 'i-1', text: '一句原话' }, null, clip50)
  assert.equal(plain.root.className, 'tdl-ctx-card tdl-receipt', 'must reuse the existing card classes')
  assert.equal(plain.root.children.length, 3, 'card must render exactly the 3 compact receipt lines')
  assert.deepEqual(
    plain.root.children.map(row => row.className),
    ['tdl-ctx-line tdl-receipt-line', 'tdl-ctx-line tdl-receipt-line', 'tdl-ctx-line tdl-receipt-line'],
  )
  const descendants = collectNodes(plain.root)
  assert.equal(descendants.filter(n => n.tagName === 'BUTTON').length, 0, 'receipt must not render any buttons')
  assert.equal(descendants.some(n => String(n.className).includes('tdl-receipt-btn')), false)
  assert.equal(descendants.some(n => String(n.className).includes('tdl-receipt-actions')), false)
  assert.equal(descendants.some(n => String(n.textContent).includes('收下')), false)

  // Updating in place refreshes the three lines cleanly without adding buttons.
  const nextCard = receipt.tdlReceiptCard(
    { id: 'i-1', text: '更新后的原话', done: false },
    { nextAction: '回复编号', meta: { kind: 'pending_decision' } },
    clip50,
  )
  receipt.tdlReceiptUpdate(plain, nextCard)
  assert.equal(plain.lines.text.value.textContent, '更新后的原话')
  assert.equal(plain.lines.stuck.value.textContent, '回复编号')
  assert.equal(plain.lines.ask.value.textContent, '推进')
  assert.equal(collectNodes(plain.root).filter(n => n.tagName === 'BUTTON').length, 0)
})

test('todolist receipt: zombie accept and 5-button strip are absent from bundle while existing row controls stay intact', async () => {
  const [bundleSrc, panelSrc, stylesSrc] = await Promise.all([
    readFile(clientBundleUrl, 'utf8'),
    readFile(new URL('../src/client/todolist/70-panel-view.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/client/todolist/40-styles-icons.js', import.meta.url), 'utf8'),
  ])
  assert.equal(bundleSrc.includes('TDL_RECEIPT_ACTIONS'), false)
  assert.equal(bundleSrc.includes('tdlReceiptAccept'), false)
  assert.equal(bundleSrc.includes('tdl-receipt-actions'), false)
  assert.equal(bundleSrc.includes('tdl-receipt-btn'), false)
  assert.equal(stylesSrc.includes('.tdl-receipt-actions'), false)
  assert.equal(stylesSrc.includes('.tdl-receipt-btn'), false)
  // Existing row controls remain preserved in panel view
  assert.ok(panelSrc.includes('tdl-check'), 'checkbox control preserved')
  assert.ok(panelSrc.includes('tdl-resume'), 'resume row button preserved')
  assert.ok(panelSrc.includes('tdl-del'), 'delete row button preserved')
  assert.ok(panelSrc.includes('tdl-expand-text'), 'inline textarea editor preserved')
})

// ---- UX-1 follow-ups: ctx-chip border-box & done-row idempotent write ----

function createTodolistBundleDom(fetchImpl) {
  const selectorsMatch = (el, sel) => {
    const s = String(sel).trim()
    if (!s) return false
    if (s.includes(',')) return s.split(',').some(part => selectorsMatch(el, part))
    // Support simple attribute/class/descendant selectors used by todolist client.
    const parts = s.split(/\s+/)
    const matchSimple = (node, simple) => {
      if (!node || node.nodeType !== 1) return false
      let rest = simple
      while (rest.length) {
        if (rest.startsWith('.')) {
          const m = rest.match(/^\.([A-Za-z0-9_-]+)/)
          if (!m) return false
          const cls = String(node.className || '').split(/\s+/)
          if (!cls.includes(m[1])) return false
          rest = rest.slice(m[0].length)
        } else if (rest.startsWith('[')) {
          const m = rest.match(/^\[([^=\]]+)(?:="([^"]*)")?\]/)
          if (!m) return false
          if (!node.hasAttribute(m[1])) return false
          if (m[2] !== undefined && node.getAttribute(m[1]) !== m[2]) return false
          rest = rest.slice(m[0].length)
        } else if (rest.startsWith('#')) {
          const m = rest.match(/^#([A-Za-z0-9_-]+)/)
          if (!m || node.id !== m[1]) return false
          rest = rest.slice(m[0].length)
        } else {
          const m = rest.match(/^([A-Za-z0-9_-]+)/)
          if (!m || node.tagName !== m[1].toUpperCase()) return false
          rest = rest.slice(m[0].length)
        }
      }
      return true
    }
    if (!matchSimple(el, parts[parts.length - 1])) return false
    let cur = el.parentNode
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchSimple(cur, parts[i])) cur = cur.parentNode
      if (!cur) return false
      cur = cur.parentNode
    }
    return true
  }

  class DomNode {
    constructor(tag, doc) {
      this.nodeType = tag === '#text' ? 3 : 1
      this.tagName = String(tag).toUpperCase()
      this.ownerDocument = doc
      this.attributes = new Map()
      this.children = []
      this.parentNode = null
      this.listeners = new Map()
      this.style = {
        setProperty(k, v) { this[k] = v },
        removeProperty(k) { delete this[k] },
      }
      this.dataset = new Proxy({}, {
        get: (_, prop) => this.getAttribute('data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase())) ?? undefined,
        set: (_, prop, val) => {
          this.setAttribute('data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase()), String(val))
          return true
        },
        deleteProperty: (_, prop) => {
          this.removeAttribute('data-' + String(prop).replace(/[A-Z]/g, m => '-' + m.toLowerCase()))
          return true
        },
      })
      this.hidden = false
      this.disabled = false
      this.readOnly = false
      this.checked = false
      this.value = ''
      this.rows = 1
      this.id = ''
      this._textContent = ''
      this.classList = {
        add: (...names) => {
          const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean))
          for (const n of names) set.add(n)
          this.className = [...set].join(' ')
        },
        remove: (...names) => {
          const rmSet = new Set(names)
          this.className = String(this.className || '').split(/\s+/).filter(c => c && !rmSet.has(c)).join(' ')
        },
        toggle: (name, force) => {
          const has = this.classList.contains(name)
          const on = force === undefined ? !has : !!force
          if (on) this.classList.add(name)
          else this.classList.remove(name)
          return on
        },
        contains: (name) => String(this.className || '').split(/\s+/).filter(Boolean).includes(name),
      }
    }
    get isConnected() {
      let cur = this
      while (cur) {
        if (cur === this.ownerDocument.documentElement) return true
        cur = cur.parentNode
      }
      return false
    }
    get childNodes() { return this.children }
    get firstChild() { return this.children[0] || null }
    get lastChild() { return this.children[this.children.length - 1] || null }
    get nextSibling() {
      if (!this.parentNode) return null
      const idx = this.parentNode.children.indexOf(this)
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null
    }
    get parentElement() { return this.parentNode }
    set className(v) { this.setAttribute('class', String(v || '')) }
    get className() { return this.getAttribute('class') || '' }
    set textContent(v) {
      this._textContent = String(v == null ? '' : v)
      this.children = []
    }
    get textContent() {
      if (this.nodeType === 3) return this._textContent
      return this.children.length ? this.children.map(c => c.textContent).join('') : this._textContent
    }
    setAttribute(k, v) {
      const key = String(k)
      const val = String(v)
      this.attributes.set(key, val)
      if (key === 'id') this.id = val
    }
    getAttribute(k) {
      const key = String(k)
      return this.attributes.has(key) ? this.attributes.get(key) : null
    }
    hasAttribute(k) { return this.attributes.has(String(k)) }
    removeAttribute(k) { this.attributes.delete(String(k)) }
    toggleAttribute(k, force) {
      const has = this.hasAttribute(k)
      const on = force === undefined ? !has : !!force
      if (on) this.setAttribute(k, '')
      else this.removeAttribute(k)
      return on
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      this.children.push(child)
      return child
    }
    append(...nodes) {
      for (const n of nodes) this.appendChild(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n)
    }
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child)
      child.parentNode = this
      if (!ref) { this.children.push(child); return child }
      const idx = this.children.indexOf(ref)
      if (idx === -1) this.children.push(child)
      else this.children.splice(idx, 0, child)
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
    removeEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      this.listeners.set(type, list.filter(x => x !== fn))
    }
    dispatchEvent(evt) {
      const list = this.listeners.get(evt.type) || []
      for (const fn of [...list]) fn(evt)
      return true
    }
    querySelectorAll(sel) {
      const out = []
      const walk = (n) => {
        for (const c of n.children) {
          if (c.nodeType === 1 && selectorsMatch(c, sel)) out.push(c)
          walk(c)
        }
      }
      walk(this)
      return out
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
    closest(sel) {
      let cur = this
      while (cur) {
        if (cur.nodeType === 1 && selectorsMatch(cur, sel)) return cur
        cur = cur.parentNode
      }
      return null
    }
    contains(other) {
      let cur = other
      while (cur) {
        if (cur === this) return true
        cur = cur.parentNode
      }
      return false
    }
    getBoundingClientRect() { return { left: 100, right: 320, top: 10, bottom: 48, width: 220, height: 38 } }
    focus() { this.ownerDocument.activeElement = this }
  }

  const document = {
    documentElement: null,
    head: null,
    body: null,
    activeElement: null,
    listeners: new Map(),
    createElement(tag) { return new DomNode(tag, document) },
    createElementNS(_ns, tag) { return new DomNode(tag, document) },
    createTextNode(text) {
      const n = new DomNode('#text', document)
      n._textContent = String(text)
      return n
    },
    querySelector(sel) { return document.documentElement.querySelector(sel) },
    querySelectorAll(sel) { return document.documentElement.querySelectorAll(sel) },
    getElementById(id) { return document.documentElement.querySelector('#' + id) },
    addEventListener(type, fn) {
      const list = document.listeners.get(type) || []
      list.push(fn)
      document.listeners.set(type, list)
    },
    removeEventListener(type, fn) {
      const list = document.listeners.get(type) || []
      document.listeners.set(type, list.filter(x => x !== fn))
    },
    dispatchEvent() { return true },
  }
  document.documentElement = new DomNode('html', document)
  document.head = document.documentElement.appendChild(new DomNode('head', document))
  document.body = document.documentElement.appendChild(new DomNode('body', document))

  const head = document.createElement('div')
  head.className = 'bt-head'
  const island = document.createElement('div')
  island.className = 'bt-island'
  head.appendChild(island)
  const side = document.createElement('div')
  side.className = 'bt-side'
  const roomRow = document.createElement('div')
  roomRow.setAttribute('aria-current', 'page')
  roomRow.setAttribute('data-room-id', 'room-1')
  roomRow.setAttribute('title', 'Test Room')
  side.appendChild(roomRow)
  document.body.append(head, side)

  const windowObj = {
    innerWidth: 1280,
    innerHeight: 900,
    addEventListener() {},
    removeEventListener() {},
    localStorage: {
      getItem(k) {
        if (k === 'dsbot-addons:components') {
          return JSON.stringify({ sidebarEnhance: false, groupTree: false, todolist: true })
        }
        return null
      },
      setItem() {},
    },
    __ModuleLoader__: {
      load(def) { windowObj.__def = def },
    },
  }

  return {
    document,
    window: windowObj,
    fetch: fetchImpl,
    getComputedStyle: () => ({ position: 'static', lineHeight: '19', paddingTop: '0', paddingBottom: '0', borderTopWidth: '0', borderBottomWidth: '0' }),
  }
}

async function mountTodolistFromBundle(fetchImpl) {
  const source = await readFile(clientBundleUrl, 'utf8')
  const env = createTodolistBundleDom(fetchImpl)
  const fn = new Function(
    'window', 'document', 'fetch', 'getComputedStyle', 'CustomEvent', 'CSS',
    source,
  )
  fn(
    env.window,
    env.document,
    env.fetch,
    env.getComputedStyle,
    class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail } },
    { escape: (v) => String(v) },
  )
  const react = {
    createElement: () => null,
    useState: v => [typeof v === 'function' ? v() : v, () => {}],
    useSyncExternalStore: (_s, g) => g(),
    useEffect: () => {},
    useRef: v => ({ current: v }),
  }
  const exported = env.window.__def.factory(spec => (spec === 'react' ? react : {}))
  const disposers = []
  const ctx = {
    effect(eff) {
      const d = eff()
      if (typeof d === 'function') disposers.push(d)
      return d
    },
    slots: {
      inject() { return () => {} },
      register() { return () => {} },
    },
    plugin(cfg) {
      const scopeDisposers = []
      const scope = {
        effect(eff) {
          const d = eff()
          if (typeof d === 'function') scopeDisposers.push(d)
          return d
        },
        slots: ctx.slots,
      }
      cfg.apply(scope)
      return { dispose() { for (const d of scopeDisposers) d() } }
    },
  }
  const rootDispose = exported.apply(ctx)
  // Let initial load() settle.
  await new Promise(r => setTimeout(r, 20))
  return {
    env,
    dispose() {
      rootDispose()
      for (const d of disposers) d()
    },
  }
}

test('todolist CSS: .tdl-ctx-chip enforces border-box so .bt-tag padding never overflows card border', async () => {
  const source = await readFile(clientBundleUrl, 'utf8')
  const chipsMatch = source.match(/\.tdl-ctx-chips\{([^}]*)\}/)
  const chipMatch = source.match(/\.tdl-ctx-chip\{([^}]*)\}/)
  assert.ok(chipsMatch, '.tdl-ctx-chips CSS rule must exist in bundle')
  assert.ok(chipMatch, '.tdl-ctx-chip CSS rule must exist in bundle')

  const chipsRule = chipsMatch[1]
  const chipRule = chipMatch[1]
  assert.match(chipsRule, /\bmin-width\s*:\s*0\b/, '.tdl-ctx-chips must allow flex shrinking via min-width:0')
  assert.match(chipRule, /\bbox-sizing\s*:\s*border-box\b/, '.tdl-ctx-chip must use border-box to absorb .bt-tag horizontal padding')
  assert.match(chipRule, /\bmin-width\s*:\s*0\b/, '.tdl-ctx-chip must set min-width:0')
  assert.match(chipRule, /\bmax-width\s*:\s*100%(?=[;\s]|$)/, '.tdl-ctx-chip must clamp max-width to 100%')

  // Box-model verification against host .bt-tag { padding: 1px 6px } inside a 300px card inner width:
  // content-box would add 12px padding past 100% (4px past 8px card padding), while border-box stays at 300px.
  const hostTagHorizontalPadding = 6 * 2
  const cardInnerWidth = 300
  const unclippedChipTextWidth = 420
  const hasBorderBox = /\bbox-sizing\s*:\s*border-box\b/.test(chipRule)
  const renderedBorderBoxWidth = hasBorderBox
    ? Math.min(unclippedChipTextWidth + hostTagHorizontalPadding, cardInnerWidth)
    : Math.min(unclippedChipTextWidth, cardInnerWidth) + hostTagHorizontalPadding
  assert.equal(renderedBorderBoxWidth, cardInnerWidth, 'chip border-box must not overflow card content width')
})

test('todolist PUT /todos is idempotent for already-done rows and unchanged item sets', async t => {
  const directory = await temporaryDirectory(t)
  const { todos, dispose } = registerPlugin({ dataPath: join(directory, 'todos.json') })
  t.after(dispose)

  const initial = await (await todos(todosRequest('PUT', 'room-1', {
    rev: 0,
    items: [todo('done-1', 'Already finished item')],
  }))).json()
  assert.equal(initial.rev, 1)

  const markedDone = await (await todos(todosRequest('PUT', 'room-1', {
    rev: 1,
    items: [{ ...initial.items[0], done: true }],
  }))).json()
  assert.equal(markedDone.rev, 2)
  assert.equal(markedDone.items[0].done, true)
  const doneUpdatedAt = markedDone.items[0].updatedAt

  // Re-sending the exact same done state must be idempotent (no rev bump, no updatedAt churn).
  const idempotent = await todos(todosRequest('PUT', 'room-1', {
    rev: 2,
    items: [markedDone.items[0]],
  }))
  assert.equal(idempotent.status, 200)
  const idempotentBody = await idempotent.json()
  assert.equal(idempotentBody.ok, true)
  assert.equal(idempotentBody.rev, 2, 're-PUTting an unchanged done row must not bump rev')
  assert.equal(idempotentBody.items[0].updatedAt, doneUpdatedAt)

  // Positive control: actually toggling done back to false MUST bump rev.
  const toggled = await (await todos(todosRequest('PUT', 'room-1', {
    rev: 2,
    items: [{ ...markedDone.items[0], done: false }],
  }))).json()
  assert.equal(toggled.rev, 3, 'real state change must still increment rev')
  assert.equal(toggled.items[0].done, false)
})

test('todolist client: done-row idempotent write sends zero PUTs on redundant check or 409-converged done state', async t => {
  const requests = []
  let scenario = 'idle'
  let serverState = {
    rev: 2,
    items: [
      {
        id: 'done-1',
        text: 'Already checked item',
        done: true,
        order: 1,
        actor: 'user',
        source: 'user',
        createdAt: '2026-12-11T00:00:00.000Z',
        updatedAt: '2026-12-11T00:00:00.000Z',
      },
      {
        id: 'open-1',
        text: 'Open item for 409 convergence',
        done: false,
        order: 2,
        actor: 'user',
        source: 'user',
        createdAt: '2026-12-11T00:00:00.000Z',
        updatedAt: '2026-12-11T00:00:00.000Z',
      },
    ],
    contexts: {},
  }

  const fetchMock = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase()
    const body = init.body ? JSON.parse(init.body) : null
    requests.push({ url: String(url), method, body })
    if (String(url).startsWith('/api/dsbot-addons/components')) {
      return new Response(JSON.stringify({
        ok: true,
        rev: 0,
        components: { sidebarEnhance: false, groupTree: false, todolist: true },
        hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (method === 'GET') {
      return new Response(JSON.stringify({ ok: true, scope: 'room-1', ...serverState }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    if (method === 'PUT') {
      if (scenario === 'conflict-already-done') {
        scenario = 'after-conflict'
        serverState = {
          ...serverState,
          rev: 3,
          items: serverState.items.map(it => (it.id === 'open-1' ? { ...it, done: true } : it)),
        }
        return new Response(JSON.stringify({ ok: false, error: { code: 'dsbot-todolist/stale-rev' } }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        })
      }
      serverState = { ...serverState, rev: body.rev + 1, items: body.items }
      return new Response(JSON.stringify({ ok: true, scope: 'room-1', rev: serverState.rev, items: serverState.items }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }

  const mounted = await mountTodolistFromBundle(fetchMock)
  t.after(() => mounted.dispose())

  const panel = mounted.env.document.querySelector('#dsbot-todolist-panel')
  assert.ok(panel, 'todolist panel must mount')
  const putCount = () => requests.filter(r => r.method === 'PUT' && r.url.includes('/api/dsbot-todolist/todos')).length

  // 1) Re-dispatching change with checked=true on an already-done row must send 0 PUTs.
  const doneWrap = panel.querySelector('.tdl-row-wrap[data-dtid="done-1"]')
  assert.ok(doneWrap, 'done row must render')
  const doneCheck = doneWrap.querySelector('.tdl-check')
  assert.equal(doneCheck.checked, true)
  doneCheck.checked = true
  doneCheck.dispatchEvent({ type: 'change', target: doneCheck })
  await new Promise(r => setTimeout(r, 20))
  assert.equal(putCount(), 0, 'redundant change on already-done row must emit zero PUT requests')
  assert.equal(mounted.env.window.__DSH_TODOLIST_STATE__().rev, 2)

  // 2) Checking an open row that hits 409 where remote state is ALREADY done must adopt rev=3 with no 2nd PUT.
  scenario = 'conflict-already-done'
  const openWrap = panel.querySelector('.tdl-row-wrap[data-dtid="open-1"]')
  assert.ok(openWrap, 'open row must render')
  const openCheck = openWrap.querySelector('.tdl-check')
  openCheck.checked = true
  openCheck.dispatchEvent({ type: 'change', target: openCheck })
  await new Promise(r => setTimeout(r, 30))
  assert.equal(putCount(), 1, '409 recovery when remote row is already done must not send a redundant 2nd PUT')
  assert.equal(mounted.env.window.__DSH_TODOLIST_STATE__().rev, 3)
  assert.equal(
    mounted.env.window.__DSH_TODOLIST_STATE__().items.find(x => x.id === 'open-1').done,
    true,
  )

  // 3) Positive control: actually unchecking a done row sends 1 PUT and bumps rev.
  const beforeUncheckPuts = putCount()
  const updatedOpenCheck = panel.querySelector('.tdl-row-wrap[data-dtid="open-1"] .tdl-check')
  updatedOpenCheck.checked = false
  updatedOpenCheck.dispatchEvent({ type: 'change', target: updatedOpenCheck })
  await new Promise(r => setTimeout(r, 20))
  assert.equal(putCount(), beforeUncheckPuts + 1, 'real toggle from done=true to done=false must send 1 PUT')
  assert.equal(mounted.env.window.__DSH_TODOLIST_STATE__().rev, 4)
})
