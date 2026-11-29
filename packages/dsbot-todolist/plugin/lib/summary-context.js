/**
 * Capture-window construction: read the room through the host's own bot
 * channel, drop noise, fold short progress chatter, bound every message and
 * fit the whole window into a token budget.
 *
 * Nothing here calls a model. The output is a plain structure that
 * summary-prompt.js renders and summary-validator.js checks evidence against.
 *
 * @module dsbot-todolist/summary-context
 */

/** One room-chat page, as served by /api/bot room-chat. */
export const ROOM_PAGE = 60

/** At most this many pages are read per capture (120 messages). */
export const MAX_PAGES = 2

/** A capture needs this many substantive new messages… */
export const MIN_NEW_MESSAGES = 2

/** …and this many characters of new body text, from people or bots alike. */
export const MIN_NEW_CHARS = 80

/** Per-message ceilings: two thirds of the head plus the tail. */
export const USER_MSG_MAX = 1500
export const BOT_MSG_MAX = 1200

/** Hard ceiling for the whole rendered window, in characters. */
export const MAX_BUDGET_CHARS = 18000

/** Substantive messages kept before the watermark for pronoun resolution. */
export const EARLIER_KEEP = 5

/** Below this length, keyword-free chatter from one speaker is folded. */
export const CHATTER_MAX_CHARS = 80

/** Room announcements are truncated to this prefix. */
export const NOTICE_MAX_CHARS = 500

/** Messages whose kind never carries progress. */
const NOISE_KINDS = new Set(['notice', 'system', 'divider', 'typing'])

/** Old summaries and empty hand-offs are not material. */
const NOISE_TEXT_RE = /【本群进展总结】|\[PASS\]|admin-passed|管理员未回复/i

/** Any of these marks a short message as carrying a conclusion or a blocker. */
const CHATTER_KEYWORD_RE = /完成|做完|已改|已修|已上|已发|已建|已补|卡|阻塞|待拍板|请确认|请拍|需要|失败|报错|错误|回滚|打回|驳回|通过|结论|决定|选择|选定|选项|产物|路径|交付|验收|下一步|断点|哪个/u

/** Speaker label used when a message has no name. */
const FALLBACK_NAME = '未知发言者'

/** The message list items carry ids; seq is monotonic within a room. */
export function messageSeq(item) {
  const seq = Number(item?.seq)
  return Number.isFinite(seq) ? seq : null
}

/** Normalize one room-chat item; null when it can never be material. */
export function normalizeMessage(item) {
  if (item === null || typeof item !== 'object') return null
  const kind = String(item.kind ?? '')
  if (NOISE_KINDS.has(kind)) return null
  const text = String(item.text ?? '').trim()
  if (!text) return null
  if (NOISE_TEXT_RE.test(text)) return null
  const who = String(item.who ?? item.botId ?? '')
  const name = String(item.name ?? '').trim() || FALLBACK_NAME
  return {
    id: item.id == null ? null : String(item.id),
    seq: messageSeq(item),
    kind: kind || 'user',
    who,
    name,
    isUser: kind === 'user',
    text,
    time: item.time == null ? null : String(item.time),
  }
}

/** Keep only material messages, preserving room order. */
export function normalizeMessages(items) {
  const out = []
  for (const item of Array.isArray(items) ? items : []) {
    const message = normalizeMessage(item)
    if (message) out.push(message)
  }
  return out
}

/**
 * Collapse runs of short, keyword-free messages from one speaker into a single
 * marker. The first and last message of a run always survive when the run is
 * longer than three, so the window keeps its edges.
 */
export function collapseProcessChatter(messages) {
  const out = []
  let run = []
  const flush = () => {
    if (run.length === 0) return
    if (run.length <= 2) {
      out.push(...run)
    } else {
      out.push(run[0])
      out.push({
        id: null,
        seq: run[run.length - 1].seq,
        kind: 'folded',
        who: run[0].who,
        name: run[0].name,
        isUser: run[0].isUser,
        folded: run.length - 2,
        text: `[省略 ${run.length - 2} 条 ${run[0].name} 过程播报]`,
        time: run[run.length - 1].time,
      })
      out.push(run[run.length - 1])
    }
    run = []
  }
  for (const message of messages) {
    const foldable = [...message.text].length < CHATTER_MAX_CHARS && !CHATTER_KEYWORD_RE.test(message.text)
    if (foldable && (run.length === 0 || run[0].who === message.who)) {
      run.push(message)
      continue
    }
    flush()
    if (foldable) run.push(message)
    else out.push(message)
  }
  flush()
  return out
}

/** Head two thirds plus tail one third, never splitting the whole text away. */
export function truncateHeadTail(text, limit) {
  const chars = [...String(text ?? '')]
  if (chars.length <= limit) return { text: chars.join(''), truncated: false }
  const headLen = Math.max(1, Math.floor((limit * 2) / 3))
  const tailLen = Math.max(1, limit - headLen - 1)
  return {
    text: chars.slice(0, headLen).join('') + '…' + chars.slice(chars.length - tailLen).join(''),
    truncated: true,
  }
}

/** Per-message ceiling chosen by speaker. */
export function messageLimit(message) {
  return message?.isUser ? USER_MSG_MAX : BOT_MSG_MAX
}

/** Total character budget for a model with `usableTokens` of context. */
export function windowBudget(usableTokens) {
  const tokens = Number.isFinite(usableTokens) && usableTokens > 0 ? usableTokens : 16384
  return Math.min(MAX_BUDGET_CHARS, Math.floor(tokens * 0.25 * 2))
}

/**
 * Fit messages into a character budget by dropping the earliest bot messages
 * first. The newest message is always kept.
 */
export function fitBudget(messages, budget) {
  const kept = messages.slice()
  let total = kept.reduce((sum, message) => sum + [...message.text].length, 0)
  let index = 0
  while (total > budget && kept.length > 1 && index < kept.length) {
    if (kept[index].isUser) { index += 1; continue }
    total -= [...kept[index].text].length
    kept.splice(index, 1)
  }
  return kept
}

/** Turn index (1-based) of each message inside the emitted window. */
export function numberMessages(messages) {
  return messages.map((message, index) => ({ ...message, turn: index + 1 }))
}

/**
 * Split a normalized message list at the watermark. New messages are those
 * after it; the few substantive messages just before it become
 * `<earlier_context>` material only.
 */
export function splitAtWatermark(messages, watermark) {
  const watermarkSeq = Number.isFinite(watermark?.seq) ? Number(watermark.seq) : null
  if (watermarkSeq === null) return { fresh: messages, earlier: [] }
  const fresh = []
  const earlier = []
  for (const message of messages) {
    const seq = message.seq
    if (seq !== null && seq > watermarkSeq) fresh.push(message)
    else earlier.push(message)
  }
  return { fresh, earlier: earlier.slice(-EARLIER_KEEP) }
}

/** Substantive message count and body length, used by the gate. */
export function gateMetrics(messages) {
  const substantive = messages.filter(message => message.kind !== 'folded')
  const chars = substantive.reduce((sum, message) => sum + [...message.text].length, 0)
  return { count: substantive.length, chars }
}

/**
 * Apply the capture gate: two substantive new messages and eighty characters
 * of body text, regardless of whether people or bots spoke.
 */
export function gateWindow(messages) {
  const metrics = gateMetrics(messages)
  if (metrics.count < MIN_NEW_MESSAGES) {
    return { ok: false, reason: 'too-few-messages', message: `当前窗口只有 ${metrics.count} 条有效新消息（至少 ${MIN_NEW_MESSAGES} 条），本次不记录`, metrics }
  }
  if (metrics.chars < MIN_NEW_CHARS) {
    return { ok: false, reason: 'too-little-text', message: `当前窗口正文只有 ${metrics.chars} 字（至少 ${MIN_NEW_CHARS} 字），本次不记录`, metrics }
  }
  return { ok: true, metrics }
}

/** Watermark advanced to the newest message actually considered. */
export function nextWatermark(messages, at) {
  let newest = null
  for (const message of messages) {
    if (message.seq === null) continue
    if (newest === null || message.seq > newest.seq) newest = message
  }
  if (!newest) return null
  return { msgId: newest.id, seq: newest.seq, at: at ?? new Date().toISOString() }
}

/** Distinct participant names, in first-seen order, capped at eight. */
export function participantsOf(messages) {
  const seen = new Set()
  const out = []
  for (const message of messages) {
    if (seen.has(message.name)) continue
    seen.add(message.name)
    out.push(message.name)
    if (out.length >= 8) break
  }
  return out
}

/**
 * Build the complete capture window from normalized messages.
 *
 * @returns {{
 *   fresh: object[], earlier: object[], numbered: object[], participants: string[],
 *   metrics: {count:number, chars:number}, gate: {ok:boolean, reason?:string, message?:string},
 *   watermark: {msgId:string|null, seq:number, at:string}|null,
 *   roomContext: {name:string, notice:string}, truncated: number
 * }}
 */
export function buildCaptureWindow({
  messages,
  watermark = null,
  room = null,
  rescan = false,
  usableTokens = null,
  now = null,
} = {}) {
  const normalized = normalizeMessages(messages)
  const { fresh, earlier } = rescan ? { fresh: normalized, earlier: [] } : splitAtWatermark(normalized, watermark)
  const collapsed = collapseProcessChatter(fresh)
  const gate = gateWindow(collapsed)
  const bounded = collapsed.map(message => {
    const { text } = truncateHeadTail(message.text, messageLimit(message))
    return { ...message, text }
  })
  const budget = windowBudget(usableTokens)
  const fitted = fitBudget(bounded, budget)
  const numbered = numberMessages(fitted)
  return {
    fresh: fitted,
    earlier: earlier.slice(-EARLIER_KEEP),
    numbered,
    participants: participantsOf(fitted),
    metrics: gate.metrics ?? gateMetrics(collapsed),
    gate,
    watermark: nextWatermark(fresh, now),
    roomContext: {
      name: String(room?.name ?? '').trim(),
      notice: truncateHeadTail(String(room?.notice ?? '').trim(), NOTICE_MAX_CHARS).text,
    },
    truncated: collapsed.length - fitted.length,
  }
}

/**
 * Read the room's latest pages through the in-process bot channel and return
 * the state, the room record, its admin bot and the raw message list.
 */
export async function collectRoomSource(bot, roomId, { pages = MAX_PAGES } = {}) {
  const state = await bot.call('state', {})
  const rooms = Array.isArray(state?.rooms) ? state.rooms : []
  const room = rooms.find(entry => entry && (String(entry.id) === String(roomId) || String(entry.sessionId ?? '') === String(roomId))) ?? null
  if (room === null) {
    return { state, room: null, adminBot: null, items: [] }
  }
  const bots = Array.isArray(state?.bots) ? state.bots : []
  const adminId = room?.admin == null ? null : String(room.admin)
  const adminBot = adminId === null ? null : bots.find(entry => entry && String(entry.id) === adminId) ?? null
  const targetRoomId = String(room.id)
  const items = []
  let cursor = null
  for (let page = 0; page < pages; page += 1) {
    const reply = await bot.call('room-chat', cursor === null ? { roomId: targetRoomId } : { roomId: targetRoomId, cursor })
    const pageItems = Array.isArray(reply?.items) ? reply.items : []
    items.unshift(...pageItems)
    const next = reply?.cursor ?? null
    if (!next) break
    cursor = next
  }
  return { state, room, adminBot, items }
}
