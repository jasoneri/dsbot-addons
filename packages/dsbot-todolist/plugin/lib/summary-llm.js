/**
 * Admin-model resolution and one streaming completion.
 *
 * The room's own admin model is preferred, matching what ds-bot does when the
 * admin speaks. If that model cannot be called directly (local providers are
 * not reachable through ctx.llm), resolution falls back quietly through
 * defaultModel, profileDefaultModel and finally the first usable model in the
 * state list.
 *
 * The call uses the public ctx.get('llm') service only: no @deepseek-ai/*
 * imports, no tools, no forced temperature, and the lowest reasoning effort the
 * model advertises. A max-tokens finish is retried once with a larger budget.
 *
 * @module dsbot-todolist/summary-llm
 */

/** Providers this prefix are host-local and cannot be streamed via ctx.llm. */
const LOCAL_PROVIDER_PREFIXES = ['local-', 'local-acp-']

/** Two-step output budget: the model's own default (capped), then double. */
export const FIRST_MAX_TOKENS = 16384
export const SECOND_MAX_TOKENS = 32768

export const isLocalProvider = provider => LOCAL_PROVIDER_PREFIXES.some(prefix => String(provider ?? '').startsWith(prefix))

/** Split a model ref into provider and model id; null when it cannot be read. */
export function splitModelRef(ref) {
  if (ref === null || ref === undefined) return null
  if (typeof ref === 'object') {
    const provider = ref.provider ?? ref.providerId
    const model = ref.model ?? ref.modelId ?? ref.id
    if (typeof provider !== 'string' || typeof model !== 'string') return null
    return { provider, model }
  }
  const text = String(ref).trim()
  if (!text) return null
  const slash = text.indexOf('/')
  if (slash <= 0 || slash === text.length - 1) return null
  return { provider: text.slice(0, slash), model: text.slice(slash + 1) }
}

/** Describe a candidate model the way the state list stores it. */
const botModelRef = bot => splitModelRef(bot?.appliedModel ?? bot?.model ?? null)

/**
 * Build the ordered candidate list: the room admin first, then the state's
 * default, its profile default, and finally every non-local model that needs no
 * key. Duplicates are dropped.
 */
export function resolveCandidates({ state, adminBot, adminId, override } = {}) {
  const out = []
  const seen = new Set()
  const push = (ref, source) => {
    if (!ref || isLocalProvider(ref.provider)) return
    const key = `${ref.provider}/${ref.model}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({ ...ref, source })
  }
  const explicit = splitModelRef(override)
  if (explicit) push(explicit, 'config.summaryModel')
  const admin = botModelRef(adminBot)
  if (admin) push(admin, 'room.admin')
  push(splitModelRef(state?.defaultModel), 'state.defaultModel')
  push(splitModelRef(state?.profileDefaultModel), 'state.profileDefaultModel')
  for (const model of Array.isArray(state?.models) ? state.models : []) {
    if (model?.needsKey) continue
    const ref = splitModelRef(model?.ref ?? model)
    push(ref, 'state.models')
  }
  if (out.length === 0) {
    // Last resort: an admin model that is local is still the best label to
    // report, even though it cannot be streamed here.
    const fallback = botModelRef(adminBot)
    if (fallback) return [{ ...fallback, source: 'room.admin', uncallable: true }]
    return []
  }
  void adminId
  return out
}

/** Lowest advertised reasoning effort, preferring an explicit "off". */
export function pickReasoningEffort(info) {
  const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []
  if (efforts.length === 0) return undefined
  const off = efforts.find(effort => String(effort?.id ?? '').toLowerCase() === 'off')
  if (off) return off.id
  return efforts[0]?.id
}

/** Usable context window of a model, or null when unknown. */
export function usableTokens(info) {
  const window = Number(info?.context?.window)
  return Number.isFinite(window) && window > 0 ? window : null
}

/** First output budget for a model: its default, capped. */
export function firstMaxTokens(info) {
  const own = Number(info?.defaultMaxTokens)
  if (Number.isFinite(own) && own > 0) return Math.min(own, FIRST_MAX_TOKENS)
  return FIRST_MAX_TOKENS
}

/** Collect one stream into text plus the finish reason. */
async function collect(stream) {
  let text = ''
  let finish = null
  for await (const chunk of stream) {
    if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
    else if (chunk?.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string' && text === '') {
      text = chunk.block.text
    } else if (chunk?.type === 'finish') finish = chunk.reason ?? null
  }
  return { text, finish }
}

/** True when the finish reason is a max-tokens stop. */
const hitMaxTokens = finish => String(finish?.kind ?? '') === 'max-tokens'

/**
 * Stream one completion from the first candidate that works.
 *
 * @param {object} llm  ctx.get('llm')
 * @param {object[]} candidates
 * @param {{system:string, user:string, signal?:AbortSignal, onAttempt?:(info:object)=>void}} input
 * @returns {Promise<{text:string, model:{provider:string,model:string,source:string}, info:object|null}>}
 */
export async function streamCompletion(llm, candidates, { system, user, signal, onAttempt } = {}) {
  if (!llm || typeof llm.stream !== 'function') throw new Error('ctx.llm 不可用，无法调用管理员模型')
  const failures = []
  for (const candidate of candidates) {
    if (candidate.uncallable) continue
    let info = null
    try {
      info = typeof llm.resolveModelInfo === 'function'
        ? await llm.resolveModelInfo(candidate.provider, candidate.model)
        : null
    } catch (error) {
      failures.push(`${candidate.provider}/${candidate.model}: ${error?.message ?? error}`)
      continue
    }
    const effort = pickReasoningEffort(info)
    let budget = firstMaxTokens(info)
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (signal?.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' })
      const messages = [{ role: 'user', content: [{ type: 'text', text: user }] }]
      let result
      try {
        result = await collect(llm.stream({
          provider: candidate.provider,
          model: candidate.model,
          system,
          messages,
          maxTokens: budget,
          ...(effort === undefined ? {} : { reasoningEffort: effort }),
          ...(signal ? { signal } : {}),
        }))
      } catch (error) {
        failures.push(`${candidate.provider}/${candidate.model}: ${error?.message ?? error}`)
        result = null
      }
      if (result === null) break
      onAttempt?.({ candidate, attempt, budget, finish: result.finish, info })
      if (hitMaxTokens(result.finish) && attempt === 0) {
        budget = Math.max(SECOND_MAX_TOKENS, budget * 2)
        continue
      }
      if (result.finish?.kind === 'error') {
        failures.push(`${candidate.provider}/${candidate.model}: ${result.finish?.failure?.message ?? '模型返回错误'}`)
        break
      }
      if (result.text.trim() === '') {
        failures.push(`${candidate.provider}/${candidate.model}: 返回空文本`)
        break
      }
      return {
        text: result.text,
        model: { provider: candidate.provider, model: candidate.model, source: candidate.source },
        info,
      }
    }
  }
  const detail = failures.length > 0 ? `（${failures.join('；')}）` : ''
  throw new Error(`管理员模型不可用${detail}`)
}
