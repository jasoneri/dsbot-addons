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
      return new Function(`${core}\nreturn { TDL_RECEIPT_ACTIONS, tdlReceiptCard, tdlReceiptRun, tdlReceiptAccept, tdlReceiptBuild, tdlReceiptUpdate }`)()
    })()
  }
  return receiptCorePromise
}

// Minimal element factory: enough for the receipt builder, and nothing that
// can talk to the network. A verb can only run through the injected deps.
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
      dispatch(type) {
        for (const listener of (this.listeners.get(type) || []).slice()) {
          listener({ type, preventDefault() {}, stopPropagation() {} })
        }
      },
    }
  }
  return { createElement: tag => node(tag) }
}

const clip50 = value => [...String(value == null ? '' : value).trim()].slice(0, MAX_TEXT).join('')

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
    assert.ok(receipt.TDL_RECEIPT_ACTIONS.some(entry => entry.label === card.ask), `${scenario.name}: ask must name a strip label`)
  }
  const long = receipt.tdlReceiptCard({ id: 'i-2', text: '长'.repeat(60) }, null, clip50)
  assert.equal([...long.text].length, MAX_TEXT, 'long original words must clip to the 50-code-point cap')
  const trimmed = receipt.tdlReceiptCard({ id: 'i-3', text: '  一句原话  ' }, null, clip50)
  assert.equal(trimmed.text, '一句原话')
})

test('todolist receipt: the reply strip renders exactly the five existing verbs', async () => {
  const receipt = await loadReceiptCore()
  const plain = receipt.tdlReceiptBuild(fakeDocument(), { id: 'i-1', text: '一句原话' }, null, {}, clip50)
  assert.equal(plain.root.className, 'tdl-ctx-card tdl-receipt', 'must reuse the existing card classes')
  assert.deepEqual(Object.keys(plain.buttons), ['accept', 'resume', 'complete', 'edit', 'remove'])
  assert.deepEqual(
    Object.values(plain.buttons).map(button => button.tagName),
    ['BUTTON', 'BUTTON', 'BUTTON', 'BUTTON', 'BUTTON'],
  )
  assert.deepEqual(
    Object.values(plain.buttons).map(button => button.textContent),
    ['收下', '推进', '完成', '改一句', '不要'],
  )
  assert.equal(plain.buttons.accept.hasAttribute('data-rec'), false, '收下 must never be recommended')
  assert.equal(plain.buttons.remove.hasAttribute('data-rec'), false, '不要 must never be recommended')
  assert.equal(plain.buttons.edit.getAttribute('data-rec'), '', 'hand-written rows recommend 改一句')
  assert.equal(plain.lines.ask.value.textContent, '改一句')

  const captured = receipt.tdlReceiptBuild(
    fakeDocument(),
    { id: 'i-2', text: '一句原话' },
    { nextAction: '回复编号', meta: { kind: 'pending_decision' } },
    {},
    clip50,
  )
  assert.equal(captured.buttons.resume.getAttribute('data-rec'), '', 'a next step recommends 推进')
  assert.equal(captured.buttons.accept.hasAttribute('data-rec'), false)
  assert.equal(captured.lines.ask.value.textContent, '推进')
})

test('todolist receipt: rendering the card performs no write and no verb', async () => {
  const receipt = await loadReceiptCore()
  const calls = []
  const deps = {}
  for (const id of ['accept', 'resume', 'complete', 'edit', 'remove']) deps[id] = () => calls.push(id)
  const item = { id: 'i-1', text: '一句原话' }
  const context = { nextAction: '回复编号', meta: { kind: 'pending_decision' } }

  const built = receipt.tdlReceiptBuild(fakeDocument(), item, context, deps, clip50)
  receipt.tdlReceiptUpdate(built, receipt.tdlReceiptCard(item, context, clip50))
  receipt.tdlReceiptUpdate(built, receipt.tdlReceiptCard(item, null, clip50))
  assert.deepEqual(calls, [], 'building and refreshing the card must not run any verb')

  // Positive control: the same strip does fire on a real click, so the empty
  // result above is a live observation rather than a vacuous one.
  built.buttons.accept.dispatch('click')
  assert.deepEqual(calls, ['accept'])
})

test('todolist receipt: one 收下 click produces exactly one clipped accept', async () => {
  const receipt = await loadReceiptCore()
  const events = []
  const deps = {}
  for (const id of ['accept', 'resume', 'complete', 'edit', 'remove']) {
    deps[id] = card => events.push({ id, text: card && card.text })
  }
  const item = { id: 'i-1', text: '把发布顺序和回滚检查写成一句话交给群管理员确认后再执行'.repeat(2) }
  const built = receipt.tdlReceiptBuild(fakeDocument(), item, null, deps, clip50)
  assert.deepEqual(events, [])

  built.buttons.accept.dispatch('click')
  assert.equal(events.length, 1, 'one click must produce exactly one accept')
  assert.equal(events[0].id, 'accept', 'no other verb may fire')
  assert.equal([...events[0].text].length, MAX_TEXT, 'accepted text must sit exactly at the cap')
  assert.ok([...events[0].text].length <= MAX_TEXT)

  const card = receipt.tdlReceiptCard(item, null, clip50)
  assert.equal(receipt.tdlReceiptRun('', card, deps), false, 'a missing action must not run a default')
  assert.equal(receipt.tdlReceiptRun('bogus', card, deps), false)
  assert.equal(events.length, 1)
})

test('todolist receipt: 收下 never duplicates a row already in the list', async () => {
  const receipt = await loadReceiptCore()
  const items = [{ id: 'i-1', text: '修复登录超时' }]
  const puts = []
  let refs = null
  const deps = {
    liveItem: () => items[0],
    liveContext: () => null,
    accept: card => receipt.tdlReceiptAccept(card, items, refs, {
      add: text => {
        puts.push(text)
        items.push({ id: 'i-' + (items.length + 1), text })
      },
    }, clip50),
  }
  refs = receipt.tdlReceiptBuild(fakeDocument(), items[0], null, deps, clip50)
  refs.buttons.accept.dispatch('click')
  assert.deepEqual(puts, [], 'same words already in this scope must not be written')
  assert.equal(items.length, 1, 'no duplicate item may appear')
  assert.equal(refs.note.hidden, false)
  assert.equal(refs.note.textContent, '已在清单')
})

test('todolist receipt: 收下 adds exactly one clipped item when the words are new', async () => {
  const receipt = await loadReceiptCore()
  const items = [{ id: 'i-1', text: '另一条待办' }]
  const puts = []
  let refs = null
  const candidate = { id: 'i-2', text: '把发布顺序和回滚检查写成一句话交给群管理员确认后再执行'.repeat(2) }
  const deps = {
    liveItem: () => candidate,
    liveContext: () => null,
    accept: card => receipt.tdlReceiptAccept(card, items, refs, {
      add: text => {
        puts.push(text)
        items.push({ id: 'i-3', text })
      },
    }, clip50),
  }
  refs = receipt.tdlReceiptBuild(fakeDocument(), candidate, null, deps, clip50)
  refs.buttons.accept.dispatch('click')
  assert.equal(puts.length, 1, 'new words must produce exactly one write')
  assert.equal(items.length, 2, 'exactly one new item')
  assert.equal([...puts[0]].length, MAX_TEXT, 'accepted text must sit at the 50-code-point cap')
  assert.equal(refs.note.hidden, true)
  assert.equal(refs.note.textContent, '')
})

test('todolist receipt: a done item never recommends a reply that cannot act', async () => {
  const receipt = await loadReceiptCore()
  const context = { meta: { kind: 'completed' } }
  const done = { id: 'i-9', text: '已经收尾的活', done: true }
  const card = receipt.tdlReceiptCard(done, context, clip50)
  assert.equal(card.ask, '改一句', '完成 on a done item would re-save an unchanged row')
  const built = receipt.tdlReceiptBuild(fakeDocument(), done, context, {}, clip50)
  assert.equal(built.buttons.complete.hasAttribute('data-rec'), false, 'no recommended mark on 完成')
  assert.equal(built.buttons.edit.getAttribute('data-rec'), '', '改一句 is the live reply')
  assert.equal(built.buttons.accept.hasAttribute('data-rec'), false, '收下 is never recommended')
  assert.equal(built.buttons.remove.hasAttribute('data-rec'), false, '不要 is never recommended')
  assert.equal(built.buttons.resume.disabled, true, '推进 is disabled on a done row')
  assert.equal(built.buttons.resume.hasAttribute('data-rec'), false, 'a disabled 推进 must not look recommended')
  assert.equal(built.lines.ask.value.textContent, '改一句')

  const doneWithNext = receipt.tdlReceiptCard(
    done,
    { nextAction: '回到群里继续', meta: { kind: 'in_progress' } },
    clip50,
  )
  assert.equal(doneWithNext.ask, '改一句', '推进 is disabled for done items')

  // Positive control: an open item with a recorded next step still recommends 推进.
  const open = { id: 'i-10', text: '还没收尾的活', done: false }
  const openBuilt = receipt.tdlReceiptBuild(
    fakeDocument(),
    open,
    { nextAction: '回到群里继续', meta: { kind: 'in_progress' } },
    {},
    clip50,
  )
  assert.equal(openBuilt.buttons.resume.getAttribute('data-rec'), '')
  assert.equal(openBuilt.buttons.complete.hasAttribute('data-rec'), false)
  assert.equal(openBuilt.buttons.accept.hasAttribute('data-rec'), false)
  assert.equal(openBuilt.buttons.remove.hasAttribute('data-rec'), false)
})

test('todolist receipt: 收下 is disabled and writes nothing when the words are in the list', async () => {
  const receipt = await loadReceiptCore()
  const items = [{ id: 'i-1', text: '修复登录超时' }]
  const events = []
  const deps = {
    liveItem: () => items[0],
    liveContext: () => null,
    liveItems: () => items,
    accept: () => events.push('accept'),
  }
  const built = receipt.tdlReceiptBuild(fakeDocument(), items[0], null, deps, clip50, items)
  assert.equal(built.buttons.accept.disabled, true, 'same words in this scope must disable 收下')
  assert.equal(built.buttons.accept.getAttribute('aria-disabled'), 'true')
  assert.equal(built.note.hidden, false, 'the already-listed explanation must be visible')
  assert.equal(built.note.textContent, '已在清单')
  built.buttons.accept.dispatch('click')
  assert.deepEqual(events, [], 'a disabled 收下 must not fire a verb')
  assert.equal(items.length, 1, 'no duplicate may appear')
})

test('todolist receipt: the recommended mark never points at 收下, 不要, or a disabled button', async () => {
  const receipt = await loadReceiptCore()
  const items = [{ id: 'i-1', text: '写周报' }]
  const states = [
    { name: 'open without next step', item: { id: 'i-1', text: '写周报', done: false }, context: null },
    { name: 'open with next step', item: { id: 'i-1', text: '写周报', done: false }, context: { nextAction: '继续写', meta: {} } },
    { name: 'done with next step', item: { id: 'i-1', text: '写周报', done: true }, context: { nextAction: '继续写', meta: {} } },
  ]
  for (const state of states) {
    const built = receipt.tdlReceiptBuild(fakeDocument(), state.item, state.context, {}, clip50, items)
    const marked = Object.entries(built.buttons).filter(([, button]) => button.hasAttribute('data-rec'))
    assert.ok(marked.length <= 1, `${state.name}: at most one recommended reply`)
    for (const [id, button] of marked) {
      assert.notEqual(id, 'accept', `${state.name}: 收下 must never be recommended`)
      assert.notEqual(id, 'remove', `${state.name}: 不要 must never be recommended`)
      assert.equal(button.disabled, false, `${state.name}: a disabled button must not be recommended`)
    }
    if (state.item.done) {
      assert.equal(built.buttons.resume.disabled, true, `${state.name}: 推进 is disabled on a done row`)
      assert.equal(built.buttons.resume.hasAttribute('data-rec'), false, `${state.name}: disabled 推进 must not look recommended`)
    }
  }
})

test('todolist receipt: 不要 asks before deleting exactly once', async () => {
  const receipt = await loadReceiptCore()
  let deletes = 0
  const deps = { remove: () => { deletes += 1 } }
  const built = receipt.tdlReceiptBuild(fakeDocument(), { id: 'i-1', text: '一句原话' }, null, deps, clip50)
  assert.equal(built.confirm.hidden, true, 'the confirmation starts closed')
  built.buttons.remove.dispatch('click')
  assert.equal(deletes, 0, 'the first click must not write')
  assert.equal(built.confirm.hidden, false, 'the first click only opens the confirmation')
  built.confirmNo.dispatch('click')
  assert.equal(deletes, 0, 'cancelling must not write')
  assert.equal(built.confirm.hidden, true)
  built.buttons.remove.dispatch('click')
  built.confirmYes.dispatch('click')
  assert.equal(deletes, 1, 'confirming deletes exactly once')
  assert.equal(built.confirm.hidden, true)
})
