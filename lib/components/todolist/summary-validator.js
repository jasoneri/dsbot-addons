/**
 * Deterministic validation of one capture answer.
 *
 * The model may rewrite a title in its own words — that is expected and is not
 * penalized. What must hold is the evidence chain: the cited ids exist in the
 * numbered window, the quoted text really occurs in the cited messages, the
 * title respects the 50-codepoint contract and is not a process-word
 * placeholder, and the item is not a duplicate of an existing todo.
 *
 * Every failure is reported as one precise Chinese sentence so the bounded
 * repair turn can address exactly those points.
 *
 * @module dsbot-todolist/summary-validator
 */

import { MAX_TEXT } from './limits.js'

export const STATES = Object.freeze(['pending_decision', 'in_progress', 'completed'])

/** Title shapes that mean "the model is talking about its own answer". */
export const META_PHRASES = Object.freeze([
  '上一条', '本条', '本次总结', '最终交付', '无需再调用工具', '无需再补充', '以上就是', '总结如下',
])

/** Process words that cannot open a title. */
export const PROCESS_LEAD_RE = /^\s*(?:验收|签字|通过|效果图|回归|收口|留证|截图|评审|结论已)/u

/** Quotes shorter than this must match exactly instead of by 2-gram overlap. */
export const QUOTE_EXACT_BELOW = 4

/** Minimum 2-gram coverage for a longer quote. */
export const QUOTE_COVERAGE_FLOOR = 0.6

/** Duplicate threshold on 2-gram Jaccard similarity. */
export const DUP_JACCARD = 0.72

/** A title this much over the cap may still be clipped gracefully. */
export const CLIP_TOLERANCE = 60

const SNAPSHOT_KEYS = Object.freeze(['goal', 'currentState', 'completed', 'blocker', 'nextAction', 'constraints', 'artifacts'])
const ARRAY_KEYS = new Set(['completed', 'constraints', 'artifacts'])
const ARRAY_CAPS = Object.freeze({ completed: 5, constraints: 4, artifacts: 6 })
const SCALAR_CAPS = Object.freeze({ goal: 100, currentState: 140, blocker: 120, nextAction: 120 })
const ITEM_CAP = Object.freeze({ completed: 60, constraints: 60, artifacts: 100 })

export const countText = text => [...String(text ?? '')].length

const squeeze = text => String(text ?? '').replace(/\s+/g, '')

/** Normalized form used for equality, containment and similarity. */
export function normalizeText(text) {
  return squeeze(text).replace(/[。．.！!？?、，,；;：:·…—－\-\s"'「」『』（）()【】[\]]+/gu, '')
}

/** Overlapping two-character grams of a normalized string. */
export function gramsOf(text) {
  const value = normalizeText(text)
  const grams = new Set()
  for (let i = 0; i + 1 < value.length; i += 1) grams.add(value.slice(i, i + 2))
  return grams
}

/** Share of `text`'s grams that appear in `pool`. */
export function coverage(text, pool) {
  const grams = gramsOf(text)
  if (grams.size === 0) return 0
  let hit = 0
  for (const gram of grams) if (pool.has(gram)) hit += 1
  return hit / grams.size
}

/** Jaccard similarity between two texts' gram sets. */
export function jaccard(a, b) {
  const left = gramsOf(a)
  const right = gramsOf(b)
  if (left.size === 0 && right.size === 0) return 1
  let shared = 0
  for (const gram of left) if (right.has(gram)) shared += 1
  const union = left.size + right.size - shared
  return union === 0 ? 1 : shared / union
}

/**
 * Extract the outermost JSON object from a model answer. Plain JSON wins; a
 * fenced block and finally the first `{` to last `}` are fallbacks.
 */
export function extractJson(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return { ok: false, error: '回答为空' }
  const attempts = [text]
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced && fenced[1]) attempts.push(fenced[1].trim())
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) attempts.push(text.slice(first, last + 1))
  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt)
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return { ok: true, value: parsed }
    } catch { /* try the next shape */ }
  }
  return { ok: false, error: '回答里没有可解析的 JSON 对象' }
}

/** Clip a title at the nearest sentence or clause boundary inside the cap. */
export function clipTitle(text, cap = MAX_TEXT) {
  const chars = [...String(text ?? '').trim()]
  if (chars.length <= cap) return chars.join('')
  const head = chars.slice(0, cap)
  for (let i = head.length - 1; i >= 0; i -= 1) {
    if ('。；！？\n'.includes(head[i])) return head.slice(0, i + 1).join('')
  }
  const cut = chars.slice(0, cap - 1)
  for (let i = cut.length - 1; i >= 0; i -= 1) {
    if ('，、'.includes(cut[i])) return cut.slice(0, i + 1).join('') + '…'
  }
  return cut.join('') + '…'
}

/** Keep a snapshot field inside its ceiling, dropping surplus array entries. */
export function boundSnapshot(snapshot) {
  const source = snapshot !== null && typeof snapshot === 'object' ? snapshot : {}
  const out = {}
  for (const key of SNAPSHOT_KEYS) {
    const value = source[key]
    if (ARRAY_KEYS.has(key)) {
      const list = Array.isArray(value) ? value : (value == null || value === '' ? [] : [value])
      out[key] = list
        .filter(entry => typeof entry === 'string' && entry.trim() !== '')
        .slice(0, ARRAY_CAPS[key])
        .map(entry => {
          const chars = [...entry.trim()]
          return chars.length > ITEM_CAP[key] ? chars.slice(0, ITEM_CAP[key]).join('') : chars.join('')
        })
    } else {
      const text = String(value ?? '').trim()
      const chars = [...text]
      out[key] = chars.length > SCALAR_CAPS[key] ? chars.slice(0, SCALAR_CAPS[key]).join('') : text
    }
  }
  return out
}

/**
 * Validate one parsed answer.
 *
 * @param {object} parsed          the model's JSON object
 * @param {object} options
 * @param {object[]} options.numbered  numbered window messages (turn, text, name)
 * @param {object[]} options.existingTodos
 * @param {boolean} [options.allowClip]  pass 2 may accept a slightly long title
 * @returns {{status:'ok', value:object} | {status:'none', reason:string} | {status:'duplicate', text:string} | {status:'invalid', errors:string[]}}
 */
export function validateAnswer(parsed, { numbered, existingTodos = [], allowClip = false } = {}) {
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { status: 'invalid', errors: ['顶层必须是 JSON 对象'] }
  }
  const status = String(parsed.status ?? '')
  if (status === 'none') {
    return { status: 'none', reason: String(parsed.reason ?? '').trim() || '模型判断窗口内没有可记录的进展' }
  }
  if (status !== 'found') return { status: 'invalid', errors: ['status 必须是 "found" 或 "none"'] }

  const errors = []
  const messages = Array.isArray(numbered) ? numbered : []
  const byTurn = new Map(messages.map(message => [`M${message.turn}`, message]))

  const ids = Array.isArray(parsed.evidence_ids) ? parsed.evidence_ids.map(String) : []
  if (ids.length === 0) {
    errors.push('evidence_ids 不能为空，至少引用 <new_messages> 里的一个编号（例如 "M12"）')
  }
  const unknown = ids.filter(id => !byTurn.has(id))
  if (unknown.length > 0) {
    errors.push(`evidence_ids 里的 ${unknown.join('、')} 不在 <new_messages> 编号表里；只能引用本次窗口的新消息`)
  }

  const quote = String(parsed.evidence_quote ?? '').trim()
  if (!quote) {
    errors.push('evidence_quote 不能为空，要从被引用的消息里原样摘一段原文')
  } else if (unknown.length === 0 && ids.length > 0) {
    const pool = new Set()
    for (const id of ids) {
      const message = byTurn.get(id)
      if (!message) continue
      for (const gram of gramsOf(message.text)) pool.add(gram)
    }
    const quoted = normalizeText(quote)
    const exact = ids.some(id => normalizeText(byTurn.get(id)?.text).includes(quoted))
    const covered = [...quoted].length < QUOTE_EXACT_BELOW ? (exact ? 1 : 0) : coverage(quote, pool)
    if (!exact && covered < QUOTE_COVERAGE_FLOOR) {
      errors.push('evidence_quote 在被引用的消息里找不到；请从原文原样摘录，不要改写或臆造')
    }
  }

  if (parsed.not_superseded !== true) {
    errors.push('not_superseded 必须是 true；如果后文否定了前文，请改引后面那条消息')
  }

  const state = String(parsed.state ?? '')
  if (!STATES.includes(state)) errors.push(`state 必须是 ${STATES.join(' / ')} 之一`)

  const todoText = String(parsed.todo_text ?? '').trim()
  const textLength = countText(todoText)
  let title = todoText
  if (textLength === 0) {
    errors.push('todo_text 不能为空')
  } else if (textLength > MAX_TEXT) {
    if (allowClip && textLength <= CLIP_TOLERANCE) {
      title = clipTitle(todoText)
    } else {
      errors.push(`todo_text 是 ${textLength} 个字符，超过 ${MAX_TEXT} 上限；请压缩到 ${MAX_TEXT} 以内`)
    }
  }
  if (title && String(title).split('\n').filter(line => line.trim() !== '').length > 2) {
    errors.push('todo_text 最多 2 行')
  }
  if (title && META_PHRASES.some(phrase => title.includes(phrase))) {
    errors.push(`todo_text 里不能出现「${META_PHRASES.find(phrase => title.includes(phrase))}」这类描述回答自身的话`)
  }
  if (title && PROCESS_LEAD_RE.test(title)) {
    errors.push('todo_text 不能以「验收 / 签字 / 通过 / 效果图 / 回归 / 收口」这类过程词开头；要写清是哪个东西、变成了什么样')
  }

  const snapshot = boundSnapshot(parsed.snapshot)
  if (state !== 'completed' && !snapshot.nextAction) {
    errors.push('state 不是 completed 时，snapshot.nextAction 必须写明恢复后的第一个动作')
  }

  if (errors.length > 0) return { status: 'invalid', errors }

  const normalizedTitle = normalizeText(title)
  for (const todo of Array.isArray(existingTodos) ? existingTodos : []) {
    const other = normalizeText(todo.text)
    if (!other || !normalizedTitle) continue
    if (normalizedTitle === other || normalizedTitle.includes(other) || other.includes(normalizedTitle)) {
      return { status: 'duplicate', text: todo.text }
    }
    if (jaccard(title, todo.text) >= DUP_JACCARD) return { status: 'duplicate', text: todo.text }
  }

  return {
    status: 'ok',
    value: {
      state,
      todoText: title,
      evidenceIds: ids,
      evidenceQuote: quote,
      notSuperseded: true,
      snapshot,
      reason: String(parsed.reason ?? '').trim(),
    },
  }
}
