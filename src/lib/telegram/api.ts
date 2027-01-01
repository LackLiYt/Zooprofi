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

export interface TelegramAnimation {
  file_id: string
  file_name?: string
  mime_type?: string
}

export interface TelegramSticker {
  file_id: string
  emoji?: string
  set_name?: string
  is_animated?: boolean
  is_video?: boolean
}

export type TelegramSupportMedia =
  | { kind: 'animation'; fileId: string; caption?: string }
  | { kind: 'sticker'; fileId: string; emoji?: string }

export interface TelegramMessage {
  message_id: number
  from?: TelegramUser
  chat: { id: number; type?: string }
  text?: string
  caption?: string
  contact?: TelegramContact
  animation?: TelegramAnimation
  sticker?: TelegramSticker
}

export interface TelegramCallbackQuery {
  id: string
  from: TelegramUser
  message?: TelegramMessage
  data?: string
}

export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
  callback_query?: TelegramCallbackQuery
}

export interface TelegramInlineButton {
  text: string
  url?: string
  callback_data?: string
}

export interface TelegramReplyMarkup {
  keyboard?: Array<Array<{ text: string; request_contact?: boolean }>>
  resize_keyboard?: boolean
  one_time_keyboard?: boolean
  remove_keyboard?: boolean
  inline_keyboard?: Array<Array<TelegramInlineButton>>
}

export interface TelegramSendOptions {
  replyMarkup?: TelegramReplyMarkup
  parseMode?: 'HTML'
  disableWebPagePreview?: boolean
}

export interface TelegramApiClient {
  sendMessage: (
    chatId: number,
    text: string,
    replyMarkupOrOptions?: TelegramReplyMarkup | TelegramSendOptions
  ) => Promise<{ message_id?: number } | void>
  sendAnimation?: (
    chatId: number,
    animation: string,
    options?: TelegramSendOptions & { caption?: string }
  ) => Promise<{ message_id?: number } | void>
  sendSticker?: (
    chatId: number,
    sticker: string,
    options?: TelegramSendOptions
  ) => Promise<{ message_id?: number } | void>
  answerCallbackQuery?: (
    callbackQueryId: string,
    text?: string,
    showAlert?: boolean
  ) => Promise<void>
  editMessageText?: (
    chatId: number,
    messageId: number,
    text: string,
    options?: TelegramSendOptions
  ) => Promise<void>
  editMessageReplyMarkup?: (
    chatId: number,
    messageId: number,
    replyMarkup?: TelegramReplyMarkup
  ) => Promise<void>
  sendChatAction?: (chatId: number, action: 'typing') => Promise<void>
}

export function requestContactKeyboard(): TelegramReplyMarkup {
  return {
    keyboard: [[{ text: '📱 Поділитися номером телефону', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  }
}

export function mainMenuKeyboard(): TelegramReplyMarkup {
  return {
    keyboard: [
      [{ text: '📦 Мої замовлення' }, { text: '🎁 Мої акції' }],
      [{ text: '💬 Підтримка' }, { text: '🔔 Сповіщення' }],
      [{ text: 'ℹ️ Допомога' }],
    ],
    resize_keyboard: true,
  }
}

export function removeKeyboard(): TelegramReplyMarkup {
  return { remove_keyboard: true }
}

/**
 * Telegram Bot API rejects non-public URLs (localhost, 127.0.0.1, *.local, bare hostnames)
 * inside inline_keyboard[].url with "Bad Request: inline keyboard button URL ... is invalid".
 */
export function isPublicTelegramButtonUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    const host = parsed.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      !host.includes('.')
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

export function optionalUrlButton(text: string, url: string): TelegramInlineButton[] {
  return isPublicTelegramButtonUrl(url) ? [{ text, url }] : []
}

function normalizeSendOptions(
  replyMarkupOrOptions?: TelegramReplyMarkup | TelegramSendOptions
): TelegramSendOptions {
  if (!replyMarkupOrOptions) return {}
  if (
    'replyMarkup' in replyMarkupOrOptions ||
    'parseMode' in replyMarkupOrOptions ||
    'disableWebPagePreview' in replyMarkupOrOptions
  ) {
    return replyMarkupOrOptions as TelegramSendOptions
  }
  return { replyMarkup: replyMarkupOrOptions as TelegramReplyMarkup }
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
    async sendMessage(chatId, text, replyMarkupOrOptions) {
      const opts = normalizeSendOptions(replyMarkupOrOptions)
      const result = await callTelegramApi<{ message_id?: number }>(token, 'sendMessage', {
        chat_id: chatId,
        text,
        ...(opts.parseMode ? { parse_mode: opts.parseMode } : {}),
        ...(opts.replyMarkup ? { reply_markup: opts.replyMarkup } : {}),
        ...(opts.disableWebPagePreview
          ? { link_preview_options: { is_disabled: true } }
          : {}),
      })
      return typeof result?.message_id === 'number' ? { message_id: result.message_id } : undefined
    },
    async sendAnimation(chatId, animation, options) {
      const result = await callTelegramApi<{ message_id?: number }>(token, 'sendAnimation', {
        chat_id: chatId,
        animation,
        ...(options?.caption ? { caption: options.caption } : {}),
        ...(options?.parseMode ? { parse_mode: options.parseMode } : {}),
        ...(options?.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
      })
      return typeof result?.message_id === 'number' ? { message_id: result.message_id } : undefined
    },
    async sendSticker(chatId, sticker, options) {
      const result = await callTelegramApi<{ message_id?: number }>(token, 'sendSticker', {
        chat_id: chatId,
        sticker,
        ...(options?.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
      })
      return typeof result?.message_id === 'number' ? { message_id: result.message_id } : undefined
    },
    async answerCallbackQuery(callbackQueryId, text, showAlert) {
      await callTelegramApi(token, 'answerCallbackQuery', {
        callback_query_id: callbackQueryId,
        ...(text ? { text } : {}),
        ...(showAlert ? { show_alert: true } : {}),
      })
    },
    async editMessageText(chatId, messageId, text, options) {
      await callTelegramApi(token, 'editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text,
        ...(options?.parseMode ? { parse_mode: options.parseMode } : {}),
        ...(options?.replyMarkup ? { reply_markup: options.replyMarkup } : {}),
        ...(options?.disableWebPagePreview
          ? { link_preview_options: { is_disabled: true } }
          : {}),
      })
    },
    async editMessageReplyMarkup(chatId, messageId, replyMarkup) {
      await callTelegramApi(token, 'editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: replyMarkup ?? { inline_keyboard: [] },
      })
    },
    async sendChatAction(chatId, action) {
      await callTelegramApi(token, 'sendChatAction', {
        chat_id: chatId,
        action,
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
    allowed_updates: ['message', 'callback_query'],
  })
}

export async function telegramSetMyCommands(botToken: string) {
  return callTelegramApi(botToken, 'setMyCommands', {
    commands: [
      { command: 'support', description: 'Техпідтримка та питання' },
      { command: 'orders', description: 'Мої замовлення' },
      { command: 'promos', description: 'Мої акції та бонуси' },
      { command: 'notifications', description: 'Налаштування сповіщень' },
      { command: 'help', description: 'Контакти та допомога' },
      { command: 'start', description: 'Почати / увійти' },
      { command: 'cancel', description: 'Скасувати поточну дію' },
    ],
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
      allowed_updates: ['message', 'callback_query'],
    },
    pollTimeout * 1000 + 10_000
  )
}
