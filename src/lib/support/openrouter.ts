export interface OpenRouterChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface OpenRouterSupportResult {
  reply: string
  needsHuman: boolean
  reason: string
  model: string
  tokensIn: number | null
  tokensOut: number | null
}

export type OpenRouterCallOutcome =
  | { ok: true; result: OpenRouterSupportResult }
  | { ok: false; error: string; status?: number }

export interface OpenRouterConfig {
  apiKey: string
  model: string
  fallbackModel?: string
  siteUrl?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

const DEFAULT_OPENROUTER_MODEL = 'openrouter/free'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

export function isSupportAiEnabled(): boolean {
  const flag = process.env.SUPPORT_AI_ENABLED?.trim().toLowerCase()
  if (flag === 'false' || flag === '0' || flag === 'off') return false
  return Boolean(process.env.OPENROUTER_API_KEY?.trim())
}

export function getOpenRouterConfig(): OpenRouterConfig | null {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim()
  if (!apiKey) return null
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL
  const fallbackModel = process.env.OPENROUTER_FALLBACK_MODEL?.trim() || undefined
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/$/, '')
  return { apiKey, model, fallbackModel, siteUrl, timeoutMs: 12_000 }
}

export function sanitizeAiReplyText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 700)
}

export function parseSupportModelOutput(rawContent: string): {
  reply: string
  needsHuman: boolean
  reason: string
} {
  const trimmed = rawContent.trim()
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  const jsonStart = withoutFence.indexOf('{')
  const jsonEnd = withoutFence.lastIndexOf('}')

  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    const candidate = withoutFence.slice(jsonStart, jsonEnd + 1)
    try {
      const parsed = JSON.parse(candidate) as {
        reply?: unknown
        needs_human?: unknown
        reason?: unknown
      }
      if (typeof parsed.reply === 'string' && parsed.reply.trim().length > 0) {
        return {
          reply: sanitizeAiReplyText(parsed.reply),
          needsHuman: Boolean(parsed.needs_human),
          reason: typeof parsed.reason === 'string' ? parsed.reason.trim().slice(0, 200) : '',
        }
      }
    } catch {
      // Fall through to plain text handling for models that don't strictly follow JSON mode
    }
  }

  return {
    reply: sanitizeAiReplyText(withoutFence),
    needsHuman: false,
    reason: '',
  }
}

async function requestSingleModel(
  model: string,
  messages: OpenRouterChatMessage[],
  config: OpenRouterConfig,
  disableReasoning = true
): Promise<OpenRouterCallOutcome> {
  const fetchFn = config.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? 12_000)

  try {
    const bodyPayload: Record<string, unknown> = {
      model,
      messages,
      max_tokens: 320,
      temperature: 0.2,
      ...(disableReasoning ? { reasoning: { enabled: false } } : {}),
    }

    const res = await fetchFn(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': config.siteUrl ?? 'https://zooprofi.ua',
        'X-Title': 'Zooprofi Support Bot',
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      // Some models reject the `reasoning` parameter with HTTP 400; retry once without it.
      if (disableReasoning && res.status === 400 && /reasoning/i.test(errText)) {
        clearTimeout(timer)
        return requestSingleModel(model, messages, config, false)
      }
      return {
        ok: false,
        status: res.status,
        error: `OpenRouter HTTP ${res.status}: ${errText.slice(0, 200)}`,
      }
    }

    const data = (await res.json()) as {
      model?: string
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>
      usage?: { prompt_tokens?: number; completion_tokens?: number }
      error?: { message?: string }
    }

    if (data.error?.message) {
      return { ok: false, error: `OpenRouter error: ${data.error.message.slice(0, 200)}` }
    }

    const rawMsgContent = data.choices?.[0]?.message?.content
    const contentText =
      typeof rawMsgContent === 'string'
        ? rawMsgContent
        : Array.isArray(rawMsgContent)
          ? rawMsgContent.map((part) => part?.text ?? '').join('')
          : ''

    if (!contentText.trim()) {
      return { ok: false, error: 'OpenRouter returned empty response' }
    }

    const parsed = parseSupportModelOutput(contentText)
    if (!parsed.reply) {
      return { ok: false, error: 'OpenRouter returned blank reply after sanitization' }
    }

    return {
      ok: true,
      result: {
        reply: parsed.reply,
        needsHuman: parsed.needsHuman,
        reason: parsed.reason,
        model: data.model ?? model,
        tokensIn: typeof data.usage?.prompt_tokens === 'number' ? data.usage.prompt_tokens : null,
        tokensOut:
          typeof data.usage?.completion_tokens === 'number' ? data.usage.completion_tokens : null,
      },
    }
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'OpenRouter request timeout'
          : err.message
        : String(err)
    return { ok: false, error: msg.slice(0, 200) }
  } finally {
    clearTimeout(timer)
  }
}

export async function callOpenRouterSupport(
  messages: OpenRouterChatMessage[],
  config: OpenRouterConfig
): Promise<OpenRouterCallOutcome> {
  const startedAt = Date.now()
  const primary = await requestSingleModel(config.model, messages, config, true)
  if (primary.ok) return primary

  const fallback = config.fallbackModel?.trim()
  const elapsedMs = Date.now() - startedAt
  const isRetryableError =
    primary.status === 429 ||
    primary.status === 404 ||
    (primary.status !== undefined && primary.status >= 500) ||
    primary.error.includes('empty response') ||
    primary.error.includes('blank reply')
  const shouldRetry =
    Boolean(fallback) && fallback !== config.model && elapsedMs < 5_000 && isRetryableError

  if (!shouldRetry || !fallback) {
    return primary
  }

  return requestSingleModel(
    fallback,
    messages,
    {
      ...config,
      timeoutMs: Math.max(3_000, (config.timeoutMs ?? 12_000) - elapsedMs),
    },
    true
  )
}
