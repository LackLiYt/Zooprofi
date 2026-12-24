export interface TelegramUser {
  id: number
  is_bot?: boolean
  first_name?: string
  last_name?: string
  username?: string
}

export interface TelegramContact {
  phone_number: string
  first_name?: string
  last_name?: string
  user_id?: number
}

export interface TelegramMessage {
  message_id: number
  from?: TelegramUser
  chat: { id: number; type?: string }
  text?: string
  contact?: TelegramContact
}

export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
}

export interface TelegramReplyMarkup {
  keyboard?: Array<Array<{ text: string; request_contact?: boolean }>>
  resize_keyboard?: boolean
  one_time_keyboard?: boolean
  remove_keyboard?: boolean
  inline_keyboard?: Array<Array<{ text: string; url?: string }>>
}

export interface TelegramApiClient {
  sendMessage: (
    chatId: number,
    text: string,
    replyMarkup?: TelegramReplyMarkup
  ) => Promise<void>
}

export function requestContactKeyboard(): TelegramReplyMarkup {
  return {
    keyboard: [[{ text: '📱 Поділитися номером телефону', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  }
}

export function removeKeyboard(): TelegramReplyMarkup {
  return { remove_keyboard: true }
}

async function callTelegramApi<T = unknown>(
  token: string,
  method: string,
  payload: Record<string, unknown>,
  timeoutMs = 10_000
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    const json = (await res.json()) as { ok: boolean; result?: T; description?: string }
    if (!res.ok || !json.ok) {
      throw new Error(json.description ?? `Telegram API ${method} failed (${res.status})`)
    }
    return json.result as T
  } finally {
    clearTimeout(timer)
  }
}

export function createTelegramApiClient(botToken?: string): TelegramApiClient {
  const token = botToken ?? process.env.TELEGRAM_BOT_TOKEN
  if (!token) {
    throw new Error('Missing TELEGRAM_BOT_TOKEN')
  }

  return {
    async sendMessage(chatId, text, replyMarkup) {
      await callTelegramApi(token, 'sendMessage', {
        chat_id: chatId,
        text,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      })
    },
  }
}

export async function telegramSetWebhook(params: {
  botToken: string
  url: string
  secretToken: string
}) {
  return callTelegramApi(params.botToken, 'setWebhook', {
    url: params.url,
    secret_token: params.secretToken,
    allowed_updates: ['message'],
  })
}

export async function telegramGetUpdates(params: {
  botToken: string
  offset?: number
  timeout?: number
}): Promise<TelegramUpdate[]> {
  const pollTimeout = params.timeout ?? 25
  return callTelegramApi<TelegramUpdate[]>(
    params.botToken,
    'getUpdates',
    {
      offset: params.offset,
      timeout: pollTimeout,
      allowed_updates: ['message'],
    },
    pollTimeout * 1000 + 10_000
  )
}
