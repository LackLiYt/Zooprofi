import type { SupabaseClient } from '@supabase/supabase-js'
import {
  removeKeyboard,
  requestContactKeyboard,
  type TelegramApiClient,
  type TelegramUpdate,
} from './api'
import { formatPhoneDisplay, normalizePhoneE164 } from './phone'
import { ensureTelegramAccount } from './service'
import { hashAuthToken } from './tokens'

export interface TelegramTokenRow {
  id: string
  purpose: 'login' | 'signup' | 'verify_phone' | 'link_account'
  user_id: string | null
  status: string
  expires_at: string
  telegram_user_id: number | null
}

export interface TelegramHandlerDeps {
  api: TelegramApiClient
  claimUpdateId: (updateId: number) => Promise<boolean>
  findActiveTokenByHash: (tokenHash: string) => Promise<TelegramTokenRow | null>
  findAwaitingTokenByTelegramUser: (telegramUserId: number) => Promise<TelegramTokenRow | null>
  updateToken: (id: string, patch: Record<string, unknown>) => Promise<void>
  linkVerifiedPhoneToUser: (params: {
    userId: string
    phone: string
    telegramUserId: number
    telegramUsername: string | null
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  registerDirectFromTelegram: (params: {
    telegramUserId: number
    telegramUsername: string | null
    firstName: string | null
    lastName: string | null
    verifiedPhone: string
  }) => Promise<{ ok: true; created: boolean } | { ok: false; error: string }>
  siteUrl?: string
}

export function createSupabaseTelegramDeps(
  admin: SupabaseClient,
  api: TelegramApiClient
): TelegramHandlerDeps {
  return {
    api,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua',
    async claimUpdateId(updateId) {
      const { error } = await admin
        .from('telegram_processed_updates')
        .insert({ update_id: updateId })
      if (error) {
        // Unique violation means Telegram retried an update we already handled
        if (error.code === '23505') return false
        throw error
      }
      return true
    },
    async findActiveTokenByHash(tokenHash) {
      const { data } = await admin
        .from('telegram_auth_tokens')
        .select('id, purpose, user_id, status, expires_at, telegram_user_id')
        .eq('token_hash', tokenHash)
        .in('status', ['pending', 'awaiting_contact'])
        .gt('expires_at', new Date().toISOString())
        .maybeSingle()
      return (data as TelegramTokenRow | null) ?? null
    },
    async findAwaitingTokenByTelegramUser(telegramUserId) {
      const { data } = await admin
        .from('telegram_auth_tokens')
        .select('id, purpose, user_id, status, expires_at, telegram_user_id')
        .eq('telegram_user_id', telegramUserId)
        .eq('status', 'awaiting_contact')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return (data as TelegramTokenRow | null) ?? null
    },
    async updateToken(id, patch) {
      await admin.from('telegram_auth_tokens').update(patch).eq('id', id)
    },
    async linkVerifiedPhoneToUser({ userId, phone, telegramUserId, telegramUsername }) {
      const { data: phoneConflict } = await admin
        .from('profiles')
        .select('id')
        .eq('phone', phone)
        .not('phone_verified_at', 'is', null)
        .neq('id', userId)
        .maybeSingle()

      if (phoneConflict) {
        return {
          ok: false,
          error: 'Цей номер телефону вже підтверджено в іншому акаунті Zooprofi.',
        }
      }

      const { data: tgConflict } = await admin
        .from('profiles')
        .select('id')
        .eq('telegram_user_id', telegramUserId)
        .neq('id', userId)
        .maybeSingle()

      if (tgConflict) {
        return {
          ok: false,
          error: 'Цей Telegram-акаунт уже привʼязаний до іншого профілю Zooprofi.',
        }
      }

      const { error } = await admin
        .from('profiles')
        .update({
          phone,
          phone_verified_at: new Date().toISOString(),
          phone_verified_via: 'telegram',
          telegram_user_id: telegramUserId,
          telegram_username: telegramUsername,
        })
        .eq('id', userId)

      if (error) return { ok: false, error: error.message }
      return { ok: true }
    },
    async registerDirectFromTelegram(params) {
      const res = await ensureTelegramAccount(admin, params)
      if (!res.ok) return res
      return { ok: true, created: res.created }
    },
  }
}

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  deps: TelegramHandlerDeps
): Promise<{ handled: boolean; reason?: string }> {
  const isFresh = await deps.claimUpdateId(update.update_id)
  if (!isFresh) {
    return { handled: false, reason: 'duplicate_update' }
  }

  const msg = update.message
  if (!msg || !msg.from) {
    return { handled: false, reason: 'no_message' }
  }

  const chatId = msg.chat.id
  const from = msg.from
  const text = (msg.text ?? '').trim()

  // 1. /cancel command
  if (/^\/cancel\b/i.test(text)) {
    const existing = await deps.findAwaitingTokenByTelegramUser(from.id)
    if (existing) {
      await deps.updateToken(existing.id, { status: 'expired' })
    }
    await deps.api.sendMessage(chatId, 'Дію скасовано.', removeKeyboard())
    return { handled: true, reason: 'cancelled' }
  }

  // 2. /start [token]
  const startMatch = text.match(/^\/start(?:\s+(\S+))?/i)
  if (startMatch) {
    const rawToken = startMatch[1]?.trim()

    if (rawToken) {
      const tokenRow = await deps.findActiveTokenByHash(hashAuthToken(rawToken))
      if (!tokenRow) {
        await deps.api.sendMessage(
          chatId,
          'Посилання недійсне або його термін дії (10 хв) закінчився. Поверніться на сайт і спробуйте ще раз.',
          removeKeyboard()
        )
        return { handled: true, reason: 'invalid_token' }
      }

      await deps.updateToken(tokenRow.id, {
        status: 'awaiting_contact',
        telegram_user_id: from.id,
        telegram_username: from.username ?? null,
        telegram_first_name: from.first_name ?? null,
        telegram_last_name: from.last_name ?? null,
      })

      const prompt =
        tokenRow.purpose === 'verify_phone' || tokenRow.purpose === 'link_account'
          ? 'Щоб підтвердити номер телефону на Zooprofi, натисніть кнопку нижче 👇'
          : 'Для швидкої реєстрації / входу на Zooprofi поділіться своїм номером телефону кнопкою нижче 👇'

      await deps.api.sendMessage(chatId, prompt, requestContactKeyboard())
      return { handled: true, reason: 'awaiting_contact' }
    }

    // Direct /start without deep-link token
    await deps.api.sendMessage(
      chatId,
      'Вітаємо у Zooprofi! 🐾\nНатисніть кнопку нижче, щоб зареєструватися та підтвердити ваш номер телефону.',
      requestContactKeyboard()
    )
    return { handled: true, reason: 'direct_start' }
  }

  // 3. Contact shared via native button
  if (msg.contact) {
    // CRITICAL security invariant: prevent spoofing by forwarding another person's contact card
    if (!msg.contact.user_id || msg.contact.user_id !== from.id) {
      await deps.api.sendMessage(
        chatId,
        '⚠️ Будь ласка, надішліть саме СВОЮ контактну картку через кнопку «📱 Поділитися номером телефону» нижче.',
        requestContactKeyboard()
      )
      return { handled: true, reason: 'spoofed_contact_rejected' }
    }

    const phone = normalizePhoneE164(msg.contact.phone_number)
    if (!phone) {
      await deps.api.sendMessage(
        chatId,
        'Не вдалося розпізнати номер телефону. Спробуйте ще раз або зверніться у підтримку.',
        removeKeyboard()
      )
      return { handled: true, reason: 'invalid_phone' }
    }

    const awaiting = await deps.findAwaitingTokenByTelegramUser(from.id)

    if (awaiting) {
      if (
        (awaiting.purpose === 'verify_phone' || awaiting.purpose === 'link_account') &&
        awaiting.user_id
      ) {
        const linked = await deps.linkVerifiedPhoneToUser({
          userId: awaiting.user_id,
          phone,
          telegramUserId: from.id,
          telegramUsername: from.username ?? null,
        })

        if (!linked.ok) {
          await deps.updateToken(awaiting.id, {
            status: 'failed',
            error_message: linked.error,
          })
          await deps.api.sendMessage(chatId, `⚠️ ${linked.error}`, removeKeyboard())
          return { handled: true, reason: 'link_conflict' }
        }

        await deps.updateToken(awaiting.id, {
          status: 'completed',
          verified_phone: phone,
          telegram_user_id: from.id,
          telegram_username: from.username ?? null,
          telegram_first_name: from.first_name ?? msg.contact.first_name ?? null,
          telegram_last_name: from.last_name ?? msg.contact.last_name ?? null,
        })

        await deps.api.sendMessage(
          chatId,
          `✅ Номер ${formatPhoneDisplay(phone)} підтверджено!\nПоверніться на сайт Zooprofi.`,
          removeKeyboard()
        )
        return { handled: true, reason: 'phone_verified' }
      }

      // login / signup flow — browser completes session creation atomically via /api/telegram/complete
      await deps.updateToken(awaiting.id, {
        status: 'completed',
        verified_phone: phone,
        telegram_user_id: from.id,
        telegram_username: from.username ?? null,
        telegram_first_name: from.first_name ?? msg.contact.first_name ?? null,
        telegram_last_name: from.last_name ?? msg.contact.last_name ?? null,
      })

      await deps.api.sendMessage(
        chatId,
        `✅ Номер ${formatPhoneDisplay(phone)} підтверджено!\nПоверніться на сайт — вхід виконається автоматично.`,
        removeKeyboard()
      )
      return { handled: true, reason: 'auth_completed' }
    }

    // No website session token -> direct registration inside Telegram bot
    const reg = await deps.registerDirectFromTelegram({
      telegramUserId: from.id,
      telegramUsername: from.username ?? null,
      firstName: from.first_name ?? msg.contact.first_name ?? null,
      lastName: from.last_name ?? msg.contact.last_name ?? null,
      verifiedPhone: phone,
    })

    if (!reg.ok) {
      await deps.api.sendMessage(chatId, `⚠️ ${reg.error}`, removeKeyboard())
      return { handled: true, reason: 'direct_reg_conflict' }
    }

    const siteUrl = deps.siteUrl ?? 'https://zooprofi.ua'
    const greeting = reg.created
      ? `🎉 Реєстрацію завершено! Номер ${formatPhoneDisplay(phone)} підтверджено.`
      : `✅ Номер ${formatPhoneDisplay(phone)} підтверджено та привʼязано до вашого акаунта.`

    await deps.api.sendMessage(chatId, greeting, removeKeyboard())
    await deps.api.sendMessage(chatId, 'Перейти до магазину Zooprofi:', {
      inline_keyboard: [[{ text: '🛒 Відкрити Zooprofi', url: siteUrl }]],
    })
    return { handled: true, reason: 'direct_registered' }
  }

  // 4. Plain text when user might try typing phone number manually
  if (text) {
    await deps.api.sendMessage(
      chatId,
      'Для підтвердження номера не можна вводити текст вручну — натисніть кнопку «📱 Поділитися номером телефону» під полем вводу або надішліть /start.',
      requestContactKeyboard()
    )
    return { handled: true, reason: 'plain_text_prompted' }
  }

  return { handled: false, reason: 'ignored' }
}
