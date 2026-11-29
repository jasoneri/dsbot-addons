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
} from '../packages/dsbot-todolist/plugin/lib/index.js'
import {
  DEFAULT_SCOPE,
  loadJson,
  migrateLegacyFile,
  ScopedStores,
} from '../packages/dsbot-todolist/plugin/lib/store.js'
import {
  closeDb,
  DB_SCHEMA_VERSION,
  openDb,
  resolveDbPath,
} from '../packages/dsbot-todolist/plugin/lib/db.js'
import {
  buildCaptureWindow,
  collapseProcessChatter,
  normalizeMessages,
} from '../packages/dsbot-todolist/plugin/lib/summary-context.js'
import {
  extractJson,
  validateAnswer,
} from '../packages/dsbot-todolist/plugin/lib/summary-validator.js'
import {
  pickReasoningEffort,
  resolveCandidates,
} from '../packages/dsbot-todolist/plugin/lib/summary-llm.js'

const manifest = JSON.parse(await readFile(
  new URL('../packages/dsbot-todolist/plugin/package.json', import.meta.url), 'utf8',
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

test('todolist manifest uses the unified dsbot-todolist package identity', () => {
  assert.equal(manifest.name, 'dsbot-todolist')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.license, 'Apache-2.0')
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
      artifacts: ['packages/dsbot-todolist/src/client/'],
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
