/**
 * The capture pipeline: one click becomes at most one todo.
 *
 *   room state + room-chat  ->  cleaned, bounded window  ->  admin model
 *   ->  deterministic validation (one repair turn at most)  ->  one atomic write
 *
 * Nothing is written unless the answer passes every check. A capture that
 * finds no progress, repeats an existing todo or cannot be validated writes
 * nothing; only `added` advances the incremental watermark, except that an
 * analysed-but-empty window also advances so the same messages are not
 * re-read, while a gate rejection leaves the watermark alone so a later
 * capture still sees those messages.
 *
 * @module dsbot-todolist/summary-capture
 */
import { MAX_TEXT } from './limits.js'
import { insertCapturedTodo, setWatermark } from './db.js'
import { buildCaptureWindow, collectRoomSource, gateWindow } from './summary-context.js'
import { OUTPUT_SCHEMA_TEXT, SYSTEM_PROMPT, renderCaptureUser, renderRepairUser } from './summary-prompt.js'
import { extractJson, validateAnswer } from './summary-validator.js'
import { resolveCandidates, streamCompletion, usableTokens } from './summary-llm.js'

/** Map the terminal state onto the todo's done flag. */
export const DONE_BY_STATE = Object.freeze({
  pending_decision: false,
  in_progress: false,
  completed: true,
})

/** Stable per-scope single-flight locks. */
const locks = new Map()

const fnv1a32 = value => {
  let hash = 0x811c9dc5
  const text = String(value)
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0
  }
  return hash >>> 0
}

/** Deterministic id for one captured window, so a retry cannot duplicate it. */
export function captureItemId(scope, runKey) {
  return 'cap-' + fnv1a32(`${scope}|${runKey}`).toString(16).padStart(8, '0')
}

/** Short original phrases used to find the source message again. */
export function anchorNeedles(messages, ids) {
  const byTurn = new Map((messages ?? []).map(message => [`M${message.turn}`, message]))
  const needles = []
  for (const id of ids) {
    const message = byTurn.get(id)
    if (!message) continue
    const squeezed = String(message.text).replace(/\s+/g, '')
    if (squeezed) needles.push([...squeezed].slice(0, 16).join(''))
    if (needles.length >= 3) break
  }
  return needles
}

/** Largest turn number cited, used for the "source turn" metadata. */
const citedTurn = ids => {
  let max = 0
  for (const id of ids) {
    const n = Number(String(id).replace(/^M/i, ''))
    if (Number.isFinite(n) && n > max) max = n
  }
  return max > 0 ? max : null
}

const existingTodoBaseline = (items, limit = 40) => (Array.isArray(items) ? items : [])
  .slice()
  .sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (Number(a.order) || 0) - (Number(b.order) || 0))
  .slice(0, limit)
  .map(item => ({ text: item.text, done: !!item.done }))

/**
 * Run one capture for `scope`.
 *
 * @param {object} input
 * @param {object} input.bot            botChannel(ctx)
 * @param {object} input.llm            ctx.get('llm')
 * @param {object} input.database       TodoDatabase
 * @param {string} input.scope
 * @param {string} [input.actor]        actor recorded on a new item
 * @param {string} [input.summaryModel] explicit model override
 * @param {boolean} [input.rescan]      ignore the watermark for this run
 * @param {AbortSignal} [input.signal]
 * @param {Date} [input.now]
 */
export async function runCapture({
  bot,
  llm,
  database,
  scope,
  actor = 'user',
  summaryModel = null,
  rescan = false,
  signal = null,
  now = new Date(),
}) {
  const nowIso = now.toISOString()
  const state = database.read(scope)
  const source = await collectRoomSource(bot, scope)
  if (source.room === null) {
    return { status: 'no-progress', reason: '当前会话不是群聊房，无法记入待办' }
  }

  const adminName = String(source.adminBot?.name ?? '').trim() || '管理员'
  const candidates = resolveCandidates({ state: source.state, adminBot: source.adminBot, adminId: source.room.admin, override: summaryModel })
  if (candidates.length === 0) {
    return { status: 'rejected', reason: '没有可直调的管理员模型，无法记入待办' }
  }

  // Resolve the first callable candidate's context window before building the
  // window, so the budget matches the model that will actually read it.
  let tokens = null
  const firstCallable = candidates.find(candidate => !candidate.uncallable)
  if (firstCallable && typeof llm?.resolveModelInfo === 'function') {
    try {
      tokens = usableTokens(await llm.resolveModelInfo(firstCallable.provider, firstCallable.model))
    } catch { tokens = null }
  }

  const window = buildCaptureWindow({
    messages: source.items,
    watermark: state.watermark,
    room: source.room,
    rescan,
    usableTokens: tokens,
    now: nowIso,
  })
  const gate = window.gate
  if (!gate.ok) return { status: 'no-progress', reason: gate.message, diagnostics: { gate: gate.reason } }
  if (window.numbered.length === 0) {
    return { status: 'no-progress', reason: '当前窗口没有可分析的新消息' }
  }

  const existingTodos = existingTodoBaseline(state.items)
  const userTurn = renderCaptureUser({
    roomContext: window.roomContext,
    existingTodos,
    earlier: window.earlier,
    numbered: window.numbered,
  })
  const schemaNote = `\n\n输出契约（字段与取值）：\n${OUTPUT_SCHEMA_TEXT}`

  const first = await streamCompletion(llm, candidates, { system: SYSTEM_PROMPT, user: userTurn + schemaNote, signal })
  const parsedFirst = extractJson(first.text)
  let outcome = parsedFirst.ok
    ? validateAnswer(parsedFirst.value, { numbered: window.numbered, existingTodos })
    : { status: 'invalid', errors: [parsedFirst.error] }

  let repaired = false
  if (outcome.status === 'invalid') {
    repaired = true
    const repairTurn = renderRepairUser({ material: userTurn + schemaNote, previous: first.text, errors: outcome.errors })
    const second = await streamCompletion(llm, [{ ...first.model, source: first.model.source }], {
      system: SYSTEM_PROMPT,
      user: repairTurn,
      signal,
    })
    const parsedSecond = extractJson(second.text)
    outcome = parsedSecond.ok
      ? validateAnswer(parsedSecond.value, { numbered: window.numbered, existingTodos, allowClip: true })
      : { status: 'invalid', errors: [parsedSecond.error] }
  }

  const diagnostics = {
    model: first.model,
    repaired,
    window: { messages: window.numbered.length, dropped: window.truncated, chars: window.metrics.chars },
  }

  if (outcome.status === 'none') {
    if (window.watermark) setWatermark(database.db, scope, window.watermark, nowIso)
    return { status: 'no-progress', reason: outcome.reason, diagnostics }
  }
  if (outcome.status === 'duplicate') {
    if (window.watermark) setWatermark(database.db, scope, window.watermark, nowIso)
    return { status: 'skipped', reason: `已有相同的待办：${outcome.text}`, diagnostics }
  }
  if (outcome.status === 'invalid') {
    return { status: 'rejected', reason: outcome.errors.join('；'), diagnostics: { ...diagnostics, errors: outcome.errors } }
  }

  const value = outcome.value
  const newest = window.numbered[window.numbered.length - 1]
  const runKey = String(window.watermark?.msgId ?? newest.id ?? newest.turn)
  const evidence = {
    roomId: scope,
    capturedAt: nowIso,
    sourceMsgId: window.watermark?.msgId ?? newest.id ?? null,
    sourceSeq: window.watermark?.seq ?? newest.seq ?? null,
    sourceTurn: citedTurn(value.evidenceIds),
    watermarkMsgId: window.watermark?.msgId ?? null,
    anchorNeedles: anchorNeedles(window.numbered, value.evidenceIds),
    participants: window.participants,
    evidenceIds: value.evidenceIds,
    evidenceQuote: value.evidenceQuote,
    adminName,
  }
  const item = {
    id: captureItemId(scope, runKey),
    text: [...value.todoText].slice(0, MAX_TEXT).join(''),
    done: DONE_BY_STATE[value.state] === true,
    actor,
    source: `capture:${adminName}#${runKey}`,
    kind: value.state,
  }
  const context = { ...value.snapshot, evidence }

  const written = insertCapturedTodo(database.db, scope, { item, context, evidence, watermark: window.watermark }, nowIso)
  if (!written.applied) {
    return { status: 'skipped', reason: '这一窗口已经记录过，本次未重复写入', diagnostics, rev: written.rev, items: written.items }
  }
  const saved = written.items.find(entry => entry.id === item.id) ?? null
  return {
    status: 'added',
    rev: written.rev,
    items: written.items,
    addedItem: saved,
    context: { ...context, meta: { kind: item.kind, resumeCount: 0, lastResumedAt: null, sourceTurn: evidence.sourceTurn, anchorNeedles: evidence.anchorNeedles } },
    diagnostics,
  }
}

/**
 * Single-flight capture: concurrent calls for one scope share the first run
 * instead of reading the same window twice.
 */
export function captureWithLock(scope, run) {
  const current = locks.get(scope)
  if (current) return current
  const promise = (async () => run())().finally(() => {
    if (locks.get(scope) === promise) locks.delete(scope)
  })
  locks.set(scope, promise)
  return promise
}

/** Test seam: whether a capture is currently in flight for `scope`. */
export const isCapturing = scope => locks.has(scope)
