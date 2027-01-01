import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '../format'
import { statusLabels } from '../order-labels'
import {
  dispatchPendingNotifications,
  enqueueAdminOrderEventNotification,
  syncAdminOrderCards,
  syncAdminSupportCards,
} from '../notifications/dispatcher'
import {
  buildAdminOrderKeyboard,
  buildAdminSupportKeyboard,
  buildOrderCustomerKeyboard,
  canAdminTransitionOrder,
  escapeHtml,
  formatAdminNewOrderMessage,
  formatDeliveryLine,
  shortOrderId,
  type OrderNotificationData,
} from '../notifications/templates'
import { looksLikePhoneEntry } from '../support/context'
import { STORE_SUPPORT_PHONE } from '../support/knowledge'
import {
  closeSupportTicketByUser,
  escalateSupportTicket,
  forwardSupportMediaToHuman,
  getActiveSupportTicketByChat,
  handleSupportMessage,
  openOrGetActiveSupportTicket,
  replyToAssignedSupportTicketFromStaff,
  syncCustomerPromptMessage,
  updateSupportTicketByStaff,
  type HandleSupportMessageResult,
} from '../support/service'
import {
  mainMenuKeyboard,
  optionalUrlButton,
  removeKeyboard,
  requestContactKeyboard,
  type TelegramApiClient,
  type TelegramReplyMarkup,
  type TelegramSupportMedia,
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

export interface LinkedProfileRow {
  id: string
  role: string
  full_name: string | null
  phone: string | null
  pet_tier?: string | null
  progress?: number | null
  telegram_notifications_enabled: boolean
  telegram_promo_opt_in: boolean
  telegram_staff_alerts: boolean
  personal_promo_enabled?: boolean
  promo_tags?: string[] | null
}

export interface BotPersonalPromo {
  id: number
  code: string
  discount_type: string
  discount_value: number
  min_order_total: number | null
  expires_at: string | null
  description: string | null
}

export interface BotSaleHighlight {
  name: string
  price: number
  compare_at_price: number
  currency: string
  slug: string
}

export interface BotOrderSummary extends OrderNotificationData {
  user_id: string | null
  created_at: string
}

const ALLOWED_ADMIN_STATUSES = new Set([
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
])

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
  findProfileByTelegramUser?: (telegramUserId: number) => Promise<LinkedProfileRow | null>
  listUserOrders?: (userId: string, limit?: number) => Promise<BotOrderSummary[]>
  getOrderById?: (orderId: string) => Promise<BotOrderSummary | null>
  findUserOrderByShortId?: (userId: string, shortId: string) => Promise<BotOrderSummary | null>
  cancelOrderAsUser?: (params: {
    orderId: string
    userId: string
  }) => Promise<{ ok: true; order: BotOrderSummary } | { ok: false; error: string }>
  updateOrderStatusAsStaff?: (params: {
    orderId: string
    actorId: string
    newStatus: string
    actorLabel?: string
    excludeChatId?: number
    excludeMessageId?: number
  }) => Promise<
    | { ok: true; oldStatus: string; order: BotOrderSummary }
    | { ok: false; error: string; order?: BotOrderSummary }
  >
  toggleNotificationPref?: (params: {
    userId: string
    field: 'telegram_notifications_enabled' | 'telegram_promo_opt_in' | 'personal_promo_enabled'
  }) => Promise<LinkedProfileRow | null>
  listUserPersonalPromos?: (profile: LinkedProfileRow) => Promise<BotPersonalPromo[]>
  listPetSaleHighlights?: (userId: string) => Promise<BotSaleHighlight[]>
  countUserStats?: (userId: string) => Promise<{ ordersCount: number; petsCount: number }>
  openSupportChat?: (params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
  }) => Promise<void>
  hasActiveSupportTicket?: (chatId: number) => Promise<boolean>
  handleSupportMessage?: (params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    text: string
  }) => Promise<HandleSupportMessageResult>
  escalateSupport?: (params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    reason: string
  }) => Promise<void>
  closeSupport?: (chatId: number) => Promise<boolean>
  trackCustomerPrompt?: (params: {
    ticketId?: string
    chatId: number
    messageId?: number | null
  }) => Promise<void>
  forwardStaffSupportReply?: (params: {
    staffUserId: string
    text?: string
    media?: TelegramSupportMedia
  }) => Promise<{ ok: true; ticketId: string } | { ok: false; error: string } | null>
  forwardCustomerSupportMedia?: (params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    media: TelegramSupportMedia
  }) => Promise<{ forwarded: boolean; ticketId?: string }>
  updateSupportTicketAsStaff?: (params: {
    ticketId: string
    actorId: string
    action: 'take' | 'close'
    actorLabel?: string
    excludeChatId?: number
    excludeMessageId?: number
  }) => Promise<
    | { ok: true; status: string; subject: string | null }
    | { ok: false; error: string; status?: string; subject?: string | null; assigned?: boolean }
  >
  siteUrl?: string
}

async function fetchFullOrder(
  admin: SupabaseClient,
  orderId: string
): Promise<BotOrderSummary | null> {
  const { data } = await admin
    .from('orders')
    .select(`
      id, user_id, status, total, currency, payment_status, payment_method, payment_provider,
      customer_name, customer_phone, customer_email, shipping_address, notes, created_at,
      items:order_items(product_name, qty, unit_price)
    `)
    .eq('id', orderId)
    .maybeSingle()

  if (!data) return null
  return {
    ...(data as unknown as BotOrderSummary),
    total: Number(data.total),
  }
}

export function createSupabaseTelegramDeps(
  admin: SupabaseClient,
  api: TelegramApiClient
): TelegramHandlerDeps {
  return {
    api,
    siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/$/, ''),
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
      const { error } = await admin.from('telegram_auth_tokens').update(patch).eq('id', id)
      if (error) {
        throw new Error(`telegram_auth_tokens update failed: ${error.message}`)
      }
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
    async findProfileByTelegramUser(telegramUserId) {
      const { data } = await admin
        .from('profiles')
        .select(
          'id, role, full_name, phone, pet_tier, progress, telegram_notifications_enabled, telegram_promo_opt_in, telegram_staff_alerts, personal_promo_enabled, promo_tags'
        )
        .eq('telegram_user_id', telegramUserId)
        .maybeSingle()
      return (data as LinkedProfileRow | null) ?? null
    },
    async listUserOrders(userId, limit = 5) {
      const { data } = await admin
        .from('orders')
        .select(`
          id, user_id, status, total, currency, payment_status, payment_method, payment_provider,
          customer_name, customer_phone, customer_email, shipping_address, notes, created_at
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit)

      return ((data ?? []) as unknown as BotOrderSummary[]).map((o) => ({
        ...o,
        total: Number(o.total),
      }))
    },
    async getOrderById(orderId) {
      if (!UUID_RE.test(orderId)) return null
      return fetchFullOrder(admin, orderId)
    },
    async findUserOrderByShortId(userId, shortId) {
      const clean = shortId.replace(/^#/, '').trim().toLowerCase()
      if (!/^[0-9a-f]{4,36}$/.test(clean)) return null
      const { data } = await admin
        .from('orders')
        .select('id')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50)

      const match = (data ?? []).find((row) => row.id.toLowerCase().startsWith(clean))
      if (!match) return null
      return fetchFullOrder(admin, match.id)
    },
    async cancelOrderAsUser({ orderId, userId }) {
      const order = await fetchFullOrder(admin, orderId)
      if (!order || order.user_id !== userId) {
        return { ok: false, error: 'Замовлення не знайдено.' }
      }
      if (order.status !== 'pending') {
        return { ok: false, error: 'Це замовлення вже не можна скасувати.' }
      }

      const { error } = await admin.rpc('set_order_status_with_audit', {
        p_order_id: orderId,
        p_new_status: 'cancelled',
        p_source: 'telegram_bot',
        p_actor_id: userId,
        p_note: 'Скасовано клієнтом через Telegram-бот',
        p_expected_status: 'pending',
        p_log_admin_audit: false,
      })
      if (error) {
        if (error.message.includes('invalid_status_transition')) {
          return { ok: false, error: 'Замовлення вже взято в роботу — скасувати неможливо.' }
        }
        return { ok: false, error: error.message }
      }

      try {
        await enqueueAdminOrderEventNotification(admin, {
          eventType: 'admin_order_cancelled',
          orderId,
          dedupeSuffix: 'tg_customer',
          payload: {
            total: order.total,
            currency: order.currency,
            customer_name: order.customer_name,
            customer_phone: order.customer_phone,
            reason: 'Скасовано клієнтом через Telegram-бот',
          },
        })
        await dispatchPendingNotifications(admin, { orderId, api })
      } catch (err) {
        console.error('cancelOrderAsUser notify error:', err)
      }

      const updated = (await fetchFullOrder(admin, orderId)) ?? { ...order, status: 'cancelled' }
      try {
        await syncAdminOrderCards(admin, {
          orderId,
          order: updated,
          actorLabel: 'Скасовано клієнтом · Telegram',
          api,
        })
      } catch (err) {
        console.error('cancelOrderAsUser sync cards error:', err)
      }
      return { ok: true, order: updated }
    },
    async updateOrderStatusAsStaff({
      orderId,
      actorId,
      newStatus,
      actorLabel,
      excludeChatId,
      excludeMessageId,
    }) {
      if (!ALLOWED_ADMIN_STATUSES.has(newStatus)) {
        return { ok: false, error: 'Недозволений статус.' }
      }
      const current = await fetchFullOrder(admin, orderId)
      if (!current) return { ok: false, error: 'Замовлення не знайдено.' }
      const expectedStatus = current.status ?? 'pending'
      if (!canAdminTransitionOrder(expectedStatus, newStatus)) {
        return {
          ok: false,
          error: `Статус уже змінено на «${statusLabels[expectedStatus] ?? expectedStatus}».`,
          order: current,
        }
      }
      const { data, error } = await admin.rpc('set_order_status_with_audit', {
        p_order_id: orderId,
        p_new_status: newStatus,
        p_source: 'telegram_bot',
        p_actor_id: actorId,
        p_note: 'Оновлено менеджером через Telegram-бот',
        p_expected_status: expectedStatus,
        p_log_admin_audit: true,
      })
      if (error) {
        if (error.message.includes('invalid_status_transition')) {
          const latest = await fetchFullOrder(admin, orderId)
          return {
            ok: false,
            error: 'Статус щойно змінив інший менеджер. Оновив картку.',
            order: latest ?? undefined,
          }
        }
        return { ok: false, error: error.message }
      }

      try {
        await dispatchPendingNotifications(admin, { orderId, api })
      } catch (err) {
        console.error('updateOrderStatusAsStaff notify error:', err)
      }

      const order = await fetchFullOrder(admin, orderId)
      if (!order) return { ok: false, error: 'Замовлення не знайдено.' }
      try {
        await syncAdminOrderCards(admin, {
          orderId,
          order,
          actorLabel: actorLabel ?? 'Менеджер · Telegram',
          excludeChatId,
          excludeMessageId,
          api,
        })
      } catch (err) {
        console.error('updateOrderStatusAsStaff sync cards error:', err)
      }
      const oldStatus = String((data as { old_status?: string } | null)?.old_status ?? '')
      return { ok: true, oldStatus, order }
    },
    async toggleNotificationPref({ userId, field }) {
      const { data: current } = await admin
        .from('profiles')
        .select(
          'id, role, full_name, phone, pet_tier, progress, telegram_notifications_enabled, telegram_promo_opt_in, telegram_staff_alerts, personal_promo_enabled, promo_tags'
        )
        .eq('id', userId)
        .maybeSingle()

      if (!current) return null
      const nextVal = !Boolean((current as Record<string, unknown>)[field])

      const { data: updated } = await admin
        .from('profiles')
        .update({ [field]: nextVal })
        .eq('id', userId)
        .select(
          'id, role, full_name, phone, pet_tier, progress, telegram_notifications_enabled, telegram_promo_opt_in, telegram_staff_alerts, personal_promo_enabled, promo_tags'
        )
        .maybeSingle()

      return (updated as LinkedProfileRow | null) ?? null
    },
    async listUserPersonalPromos(profile) {
      if (profile.personal_promo_enabled === false) return []
      const [{ data: codes }, { data: usages }] = await Promise.all([
        admin
          .from('promo_codes')
          .select(
            'id, code, discount_type, discount_value, min_order_total, expires_at, description, target_user_id, target_tag, max_uses, used_count'
          )
          .eq('is_active', true)
          .eq('is_personalized', true)
          .order('created_at', { ascending: false }),
        admin
          .from('promo_code_usages')
          .select('promo_code_id')
          .eq('user_id', profile.id),
      ])

      const usedIds = new Set((usages ?? []).map((u) => u.promo_code_id))
      const tagSet = new Set(profile.promo_tags ?? [])
      const now = Date.now()

      return (codes ?? [])
        .filter((c) => !c.expires_at || new Date(c.expires_at).getTime() > now)
        .filter((c) => c.max_uses == null || c.used_count < c.max_uses)
        .filter((c) => !usedIds.has(c.id))
        .filter((c) => {
          if (c.target_user_id && c.target_user_id !== profile.id) return false
          if (c.target_tag && !tagSet.has(c.target_tag)) return false
          return true
        })
        .map((c) => ({
          id: c.id,
          code: c.code,
          discount_type: c.discount_type,
          discount_value: Number(c.discount_value),
          min_order_total: c.min_order_total != null ? Number(c.min_order_total) : null,
          expires_at: c.expires_at,
          description: c.description,
        }))
    },
    async listPetSaleHighlights(userId) {
      const { data: pets } = await admin
        .from('pets')
        .select('species')
        .eq('user_id', userId)

      const species = Array.from(
        new Set((pets ?? []).map((p) => p.species).filter((s) => s === 'cat' || s === 'dog'))
      )

      const baseSelect =
        'name, slug, price, compare_at_price, currency, category:categories(pet_type)'

      const { data: products } = await admin
        .from('products')
        .select(baseSelect)
        .eq('is_active', true)
        .gt('stock_qty', 0)
        .not('compare_at_price', 'is', null)
        .gt('compare_at_price', 0)
        .order('updated_at', { ascending: false })
        .limit(20)

      const valid = (products ?? [])
        .filter((p) => p.compare_at_price != null && Number(p.compare_at_price) > Number(p.price))
        .map((p) => {
          const cat = Array.isArray(p.category) ? p.category[0] : p.category
          return {
            name: p.name,
            slug: p.slug,
            price: Number(p.price),
            compare_at_price: Number(p.compare_at_price),
            currency: p.currency ?? 'UAH',
            petType: (cat as { pet_type?: string } | null)?.pet_type ?? null,
          }
        })

      const matched =
        species.length > 0 ? valid.filter((p) => p.petType && species.includes(p.petType)) : []
      const chosen = (matched.length > 0 ? matched : valid).slice(0, 3)

      return chosen.map(({ name, slug, price, compare_at_price, currency }) => ({
        name,
        slug,
        price,
        compare_at_price,
        currency,
      }))
    },
    async countUserStats(userId) {
      const [ordersRes, petsRes] = await Promise.all([
        admin.from('orders').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        admin.from('pets').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      ])
      return { ordersCount: ordersRes.count ?? 0, petsCount: petsRes.count ?? 0 }
    },
    async openSupportChat({ chatId, telegramUserId, telegramUsername, userId }) {
      await openOrGetActiveSupportTicket(admin, {
        chatId,
        telegramUserId,
        telegramUsername,
        userId,
      })
    },
    async hasActiveSupportTicket(chatId) {
      const active = await getActiveSupportTicketByChat(admin, chatId)
      return Boolean(active)
    },
    async handleSupportMessage({ chatId, telegramUserId, telegramUsername, userId, text }) {
      return handleSupportMessage({
        admin,
        api,
        chatId,
        telegramUserId,
        telegramUsername,
        userId,
        text,
        siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/$/, ''),
      })
    },
    async escalateSupport({ chatId, telegramUserId, telegramUsername, userId, reason }) {
      await escalateSupportTicket(admin, {
        chatId,
        telegramUserId,
        telegramUsername,
        userId,
        reason,
        api,
      })
    },
    async closeSupport(chatId) {
      return closeSupportTicketByUser(admin, chatId, api)
    },
    async trackCustomerPrompt({ ticketId, chatId, messageId }) {
      const targetTicketId =
        ticketId ?? (await getActiveSupportTicketByChat(admin, chatId))?.id ?? null
      if (!targetTicketId) return
      await syncCustomerPromptMessage(admin, api, {
        ticketId: targetTicketId,
        chatId,
        nextMessageId: messageId ?? null,
      })
    },
    async forwardStaffSupportReply({ staffUserId, text, media }) {
      return replyToAssignedSupportTicketFromStaff(admin, api, { staffUserId, text, media })
    },
    async forwardCustomerSupportMedia({ chatId, telegramUserId, telegramUsername, userId, media }) {
      return forwardSupportMediaToHuman(admin, api, {
        chatId,
        telegramUserId,
        telegramUsername,
        userId,
        media,
        siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/$/, ''),
      })
    },
    async updateSupportTicketAsStaff({
      ticketId,
      actorId,
      action,
      actorLabel,
      excludeChatId,
      excludeMessageId,
    }) {
      if (!UUID_RE.test(ticketId)) {
        return { ok: false, error: 'Некоректний ID звернення.' }
      }
      const res = await updateSupportTicketByStaff(admin, { ticketId, actorId, action })
      if (!res.ok) {
        return {
          ok: false,
          error: res.error,
          status: res.ticket?.status,
          subject: res.ticket?.subject,
          assigned: Boolean(res.ticket?.assigned_to),
        }
      }
      try {
        if (action === 'close') {
          await syncCustomerPromptMessage(admin, api, {
            ticketId,
            chatId: Number(res.ticket.telegram_chat_id),
            previousMessageId:
              typeof res.ticket.last_customer_prompt_message_id === 'number'
                ? res.ticket.last_customer_prompt_message_id
                : null,
            nextMessageId: null,
          })
        }
        await syncAdminSupportCards(admin, {
          ticketId,
          closed: action === 'close',
          assigned: action === 'take',
          stateLabel: action === 'take' ? 'Взято в роботу' : 'Закрито',
          actorLabel,
          subject: res.ticket.subject,
          excludeChatId,
          excludeMessageId,
          api,
        })
      } catch (err) {
        console.error('updateSupportTicketAsStaff sync cards error:', err)
      }
      return { ok: true, status: res.ticket.status, subject: res.ticket.subject }
    },
  }
}

function buildNotificationsMessage(profile: LinkedProfileRow): {
  text: string
  replyMarkup: TelegramReplyMarkup
} {
  const orderState = profile.telegram_notifications_enabled ? '✅ Увімкнено' : '🔕 Вимкнено'
  const promoState = profile.telegram_promo_opt_in ? '✅ Увімкнено' : '🔕 Вимкнено'
  const personalState =
    profile.personal_promo_enabled !== false ? '✅ Увімкнено' : '🔕 Вимкнено'

  const text = [
    '<b>🔔 Налаштування сповіщень Zooprofi</b>',
    '',
    `• Статуси моїх замовлень: <b>${orderState}</b>`,
    `• Акції у Telegram: <b>${promoState}</b>`,
    `• Персоналізовані акції та бонуси: <b>${personalState}</b>`,
  ].join('\n')

  return {
    text,
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: profile.telegram_notifications_enabled
              ? '🔕 Вимкнути статуси замовлень'
              : '🔔 Увімкнути статуси замовлень',
            callback_data: 'notif:toggle:orders',
          },
        ],
        [
          {
            text: profile.telegram_promo_opt_in
              ? '🔕 Вимкнути акції у Telegram'
              : '🎁 Увімкнути акції у Telegram',
            callback_data: 'notif:toggle:promo',
          },
        ],
        [
          {
            text:
              profile.personal_promo_enabled !== false
                ? '🔕 Вимкнути персональні акції'
                : '✨ Увімкнути персональні акції',
            callback_data: 'notif:toggle:personal',
          },
        ],
      ],
    },
  }
}

async function buildPromosView(
  profile: LinkedProfileRow,
  deps: TelegramHandlerDeps
): Promise<{ text: string; replyMarkup?: TelegramReplyMarkup }> {
  const siteUrl = deps.siteUrl ?? 'https://zooprofi.ua'
  const tier = escapeHtml(profile.pet_tier?.trim() || 'Novice')
  const progress = Math.max(0, Math.min(100, profile.progress ?? 50))
  const stats = (await deps.countUserStats?.(profile.id)) ?? null

  const lines = [
    '<b>🎁 Мої акції та бонуси</b>',
    `Рівень акаунта: <b>${tier}</b> (${progress}%)`,
  ]
  if (stats) {
    lines.push(`Замовлень: <b>${stats.ordersCount}</b> · Улюбленців: <b>${stats.petsCount}</b>`)
  }

  if (profile.personal_promo_enabled === false) {
    lines.push(
      '',
      'Персоналізовані акції зараз вимкнені. Увімкніть їх кнопкою нижче, щоб отримувати особисті промокоди та знижки.'
    )
    const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = [
      [{ text: '✨ Увімкнути персональні акції', callback_data: 'notif:toggle:personal' }],
    ]
    const webBtn = optionalUrlButton('🌐 Відкрити на сайті', `${siteUrl}/account/promotions`)
    if (webBtn.length > 0) rows.push(webBtn)
    return { text: lines.join('\n'), replyMarkup: { inline_keyboard: rows } }
  }

  const promos = (await deps.listUserPersonalPromos?.(profile)) ?? []
  const highlights = (await deps.listPetSaleHighlights?.(profile.id)) ?? []

  lines.push('')
  if (promos.length === 0) {
    lines.push('<b>Промокоди:</b> активних персональних промокодів поки немає.')
  } else {
    lines.push('<b>Ваші персональні промокоди:</b>')
    for (const p of promos.slice(0, 6)) {
      const discount =
        p.discount_type === 'percent'
          ? `−${p.discount_value}%`
          : `−${formatPrice(p.discount_value)}`
      const details: string[] = [discount]
      if (p.min_order_total != null && p.min_order_total > 0) {
        details.push(`від ${formatPrice(p.min_order_total)}`)
      }
      if (p.expires_at) {
        details.push(
          `до ${new Date(p.expires_at).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' })}`
        )
      }
      lines.push(`• <code>${escapeHtml(p.code)}</code> — <b>${escapeHtml(details.join(', '))}</b>`)
      if (p.description) {
        lines.push(`  <i>${escapeHtml(p.description)}</i>`)
      }
    }
    lines.push('', 'Натисніть на промокод, щоб скопіювати його для кошика.')
  }

  if (highlights.length > 0) {
    lines.push('', '<b>🔥 Підібрані акційні товари:</b>')
    for (const item of highlights.slice(0, 3)) {
      const pct = Math.round((1 - item.price / item.compare_at_price) * 100)
      lines.push(
        `• ${escapeHtml(item.name)} — <b>${escapeHtml(formatPrice(item.price, item.currency))}</b> (−${pct}%)`
      )
    }
  }

  const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = [
    [{ text: '🔄 Оновити список', callback_data: 'promo:list' }],
  ]
  const webBtn = optionalUrlButton('🛒 Усі акції на сайті', `${siteUrl}/account/promotions`)
  if (webBtn.length > 0) rows.push(webBtn)

  return { text: lines.join('\n'), replyMarkup: { inline_keyboard: rows } }
}

function formatCustomerOrderDetail(order: BotOrderSummary): string {
  const statusLabel = statusLabels[order.status ?? 'pending'] ?? order.status ?? 'pending'
  const createdDate = new Date(order.created_at).toLocaleString('uk-UA', {
    timeZone: 'Europe/Kyiv',
    dateStyle: 'short',
    timeStyle: 'short',
  })

  const lines = [
    `📦 <b>Замовлення #${escapeHtml(shortOrderId(order.id))}</b>`,
    `Статус: <b>${escapeHtml(statusLabel)}</b>`,
    `Дата: ${escapeHtml(createdDate)}`,
    `Сума: <b>${escapeHtml(formatPrice(order.total, order.currency ?? 'UAH'))}</b>`,
  ]
  if (order.shipping_address) {
    lines.push(`Доставка: ${formatDeliveryLine(order.shipping_address)}`)
  }
  if (order.items && order.items.length > 0) {
    lines.push('', '<b>Товари:</b>')
    for (const item of order.items.slice(0, 10)) {
      lines.push(
        `• ${escapeHtml(item.product_name)} × ${item.qty} — ${escapeHtml(formatPrice(item.unit_price * item.qty, order.currency ?? 'UAH'))}`
      )
    }
  }
  if (order.notes) {
    lines.push('', `Примітка: ${escapeHtml(order.notes)}`)
  }
  return lines.join('\n')
}

async function handleOrdersList(chatId: number, tgUserId: number, deps: TelegramHandlerDeps) {
  const profile = await deps.findProfileByTelegramUser?.(tgUserId)
  if (!profile) {
    await deps.api.sendMessage(
      chatId,
      'Щоб переглядати замовлення, спочатку підтвердіть номер телефону кнопкою нижче 👇',
      requestContactKeyboard()
    )
    return { handled: true, reason: 'orders_unlinked' }
  }

  const orders = (await deps.listUserOrders?.(profile.id, 5)) ?? []
  const siteUrl = deps.siteUrl ?? 'https://zooprofi.ua'

  if (orders.length === 0) {
    const catalogBtn = optionalUrlButton('🛒 Відкрити каталог', `${siteUrl}/search`)
    await deps.api.sendMessage(
      chatId,
      'У вас поки немає замовлень 🐾\nЗазирніть у наш каталог!',
      catalogBtn.length > 0 ? { inline_keyboard: [catalogBtn] } : undefined
    )
    return { handled: true, reason: 'orders_empty' }
  }

  const lines = ['<b>📦 Ваші останні замовлення:</b>', '']
  const buttons: NonNullable<TelegramReplyMarkup['inline_keyboard']> = []

  for (const order of orders) {
    const label = statusLabels[order.status ?? 'pending'] ?? order.status ?? 'pending'
    const date = new Date(order.created_at).toLocaleDateString('uk-UA', {
      timeZone: 'Europe/Kyiv',
    })
    lines.push(
      `• <b>#${escapeHtml(shortOrderId(order.id))}</b> — ${escapeHtml(label)} · ${escapeHtml(formatPrice(order.total, order.currency ?? 'UAH'))} (${escapeHtml(date)})`
    )
    buttons.push([
      {
        text: `#${shortOrderId(order.id)} · ${label}`,
        callback_data: `ord:view:${order.id}`,
      },
    ])
  }

  const allOrdersBtn = optionalUrlButton('🌐 Усі замовлення на сайті', `${siteUrl}/account/orders`)
  if (allOrdersBtn.length > 0) {
    buttons.push(allOrdersBtn)
  }

  await deps.api.sendMessage(chatId, lines.join('\n'), {
    parseMode: 'HTML',
    replyMarkup: { inline_keyboard: buttons },
  })
  return { handled: true, reason: 'orders_listed' }
}

async function handleCallbackQuery(
  update: TelegramUpdate,
  deps: TelegramHandlerDeps
): Promise<{ handled: boolean; reason?: string }> {
  const cq = update.callback_query
  if (!cq) return { handled: false, reason: 'no_callback' }

  const data = (cq.data ?? '').trim()
  const chatId = cq.message?.chat.id
  const messageId = cq.message?.message_id
  const siteUrl = deps.siteUrl ?? 'https://zooprofi.ua'

  const answer = (text?: string, showAlert = false) =>
    deps.api.answerCallbackQuery?.(cq.id, text, showAlert).catch((err) => {
      console.error('telegram answerCallbackQuery error:', err)
    }) ?? Promise.resolve()

  const safeEdit = async (
    targetChatId: number,
    targetMessageId: number,
    text: string,
    options?: Parameters<NonNullable<TelegramApiClient['editMessageText']>>[3]
  ) => {
    try {
      await deps.api.editMessageText?.(targetChatId, targetMessageId, text, options)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('message is not modified')) {
        console.error('telegram editMessageText error:', msg)
      }
    }
  }

  const safeClearMarkup = async (targetChatId: number, targetMessageId: number) => {
    try {
      await deps.api.editMessageReplyMarkup?.(targetChatId, targetMessageId, {
        inline_keyboard: [],
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('message is not modified')) {
        console.error('telegram editMessageReplyMarkup error:', msg)
      }
    }
  }

  if (!chatId || !messageId) {
    await answer()
    return { handled: false, reason: 'callback_no_message' }
  }

  // 1. Notification & personalized promo toggles
  if (
    data === 'notif:toggle:orders' ||
    data === 'notif:toggle:promo' ||
    data === 'notif:toggle:personal'
  ) {
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    if (!profile) {
      await answer('Спочатку авторизуйтесь через /start', true)
      return { handled: true, reason: 'notif_unlinked' }
    }
    const field =
      data === 'notif:toggle:orders'
        ? 'telegram_notifications_enabled'
        : data === 'notif:toggle:promo'
          ? 'telegram_promo_opt_in'
          : 'personal_promo_enabled'
    const updated = await deps.toggleNotificationPref?.({ userId: profile.id, field })
    if (!updated) {
      await answer('Не вдалося оновити налаштування', true)
      return { handled: true, reason: 'notif_error' }
    }
    const rendered = buildNotificationsMessage(updated)
    await safeEdit(chatId, messageId, rendered.text, {
      parseMode: 'HTML',
      replyMarkup: rendered.replyMarkup,
    })
    await answer('Збережено ✓')
    return { handled: true, reason: 'notif_toggled' }
  }

  // 1b. Personalized promotions & bonuses list
  if (data === 'promo:list') {
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    if (!profile) {
      await answer('Спочатку авторизуйтесь через /start', true)
      return { handled: true, reason: 'promos_unlinked' }
    }
    const view = await buildPromosView(profile, deps)
    await safeEdit(chatId, messageId, view.text, {
      parseMode: 'HTML',
      replyMarkup: view.replyMarkup,
    })
    await answer()
    return { handled: true, reason: 'promos_listed' }
  }

  // 2. Customer order detail view
  const viewMatch = data.match(/^ord:view:(.+)$/)
  if (viewMatch) {
    const orderId = viewMatch[1]
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    const order = await deps.getOrderById?.(orderId)
    if (!profile || !order || order.user_id !== profile.id) {
      await answer('Замовлення не знайдено або недоступне.', true)
      return { handled: true, reason: 'order_forbidden' }
    }

    await safeEdit(chatId, messageId, formatCustomerOrderDetail(order), {
      parseMode: 'HTML',
      replyMarkup: buildOrderCustomerKeyboard(order.id, siteUrl, order.status === 'pending'),
    })
    await answer()
    return { handled: true, reason: 'order_viewed' }
  }

  // 3. Customer cancel confirmation prompt
  const cancelAskMatch = data.match(/^ord:cancel:(.+)$/)
  if (cancelAskMatch) {
    const orderId = cancelAskMatch[1]
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    const order = await deps.getOrderById?.(orderId)
    if (!profile || !order || order.user_id !== profile.id) {
      await answer('Замовлення не знайдено або недоступне.', true)
      return { handled: true, reason: 'order_cancel_forbidden' }
    }
    if (order.status !== 'pending') {
      await answer('Скасувати можна лише замовлення у статусі «Очікує підтвердження».', true)
      return { handled: true, reason: 'order_cancel_disallowed' }
    }

    await safeEdit(
      chatId,
      messageId,
      `❓ <b>Скасувати замовлення #${escapeHtml(shortOrderId(order.id))}?</b>\nЦю дію неможливо буде повернути.`,
      {
        parseMode: 'HTML',
        replyMarkup: {
          inline_keyboard: [
            [
              { text: 'Так, скасувати', callback_data: `ord:cancel_ok:${order.id}` },
              { text: 'Назад', callback_data: `ord:view:${order.id}` },
            ],
          ],
        },
      }
    )
    await answer()
    return { handled: true, reason: 'order_cancel_prompt' }
  }

  // 4. Customer confirmed cancel
  const cancelOkMatch = data.match(/^ord:cancel_ok:(.+)$/)
  if (cancelOkMatch) {
    const orderId = cancelOkMatch[1]
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    if (!profile) {
      await answer('Спочатку авторизуйтесь через /start', true)
      return { handled: true, reason: 'order_cancel_unlinked' }
    }
    const res = await deps.cancelOrderAsUser?.({ orderId, userId: profile.id })
    if (!res || !res.ok) {
      await answer(res?.error ?? 'Не вдалося скасувати замовлення.', true)
      return { handled: true, reason: 'order_cancel_failed' }
    }
    await safeEdit(chatId, messageId, formatCustomerOrderDetail(res.order), {
      parseMode: 'HTML',
      replyMarkup: buildOrderCustomerKeyboard(res.order.id, siteUrl, false),
    })
    await answer('Замовлення скасовано')
    return { handled: true, reason: 'order_cancelled_by_customer' }
  }

  // 5. Admin inline status change (STRICT DB role check!)
  const adminStatusMatch = data.match(/^adm:st:([^:]+):([a-z_]+)$/)
  if (adminStatusMatch) {
    const [, orderId, nextStatus] = adminStatusMatch
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    if (!profile || !['admin', 'manager'].includes(profile.role)) {
      await answer('⛔ Недостатньо прав для зміни статусу замовлення.', true)
      return { handled: true, reason: 'admin_status_forbidden' }
    }
    if (!ALLOWED_ADMIN_STATUSES.has(nextStatus)) {
      await answer('Непідтримуваний статус.', true)
      return { handled: true, reason: 'admin_status_invalid' }
    }

    const res = await deps.updateOrderStatusAsStaff?.({
      orderId,
      actorId: profile.id,
      newStatus: nextStatus,
      actorLabel: `${profile.full_name ?? 'Менеджер'} · Telegram`,
      excludeChatId: chatId,
      excludeMessageId: messageId,
    })
    if (!res || !res.ok) {
      if (res?.order) {
        const currentLabel = statusLabels[res.order.status ?? 'pending'] ?? res.order.status ?? ''
        await safeEdit(
          chatId,
          messageId,
          [
            formatAdminNewOrderMessage(res.order),
            '',
            `ℹ️ Поточний статус: <b>${escapeHtml(currentLabel)}</b>`,
          ].join('\n'),
          {
            parseMode: 'HTML',
            replyMarkup: buildAdminOrderKeyboard(res.order.id, siteUrl, res.order.status),
          }
        )
      }
      await answer(res?.error ?? 'Не вдалося оновити статус.', true)
      return { handled: true, reason: 'admin_status_failed' }
    }

    const actorName = escapeHtml(profile.full_name ?? 'Менеджер')
    const statusLabel = statusLabels[res.order.status ?? nextStatus] ?? nextStatus
    const updatedText = [
      formatAdminNewOrderMessage(res.order),
      '',
      `✏️ Статус змінено на <b>${escapeHtml(statusLabel)}</b> (${actorName} · Telegram)`,
    ].join('\n')

    await safeEdit(chatId, messageId, updatedText, {
      parseMode: 'HTML',
      replyMarkup: buildAdminOrderKeyboard(res.order.id, siteUrl, res.order.status),
    })
    await answer(`Статус: ${statusLabel} ✓`)
    return { handled: true, reason: 'admin_status_updated' }
  }

  // 6. Customer support inline actions
  if (data === 'sup:escalate') {
    if (!deps.escalateSupport) {
      await answer('Підтримка тимчасово недоступна.', true)
      return { handled: true, reason: 'support_unavailable' }
    }
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    await deps.escalateSupport({
      chatId,
      telegramUserId: cq.from.id,
      telegramUsername: cq.from.username ?? null,
      userId: profile?.id ?? null,
      reason: 'Клієнт натиснув «Покликати оператора»',
    })
    await safeClearMarkup(chatId, messageId)
    await deps.api.sendMessage(
      chatId,
      `Передав ваше звернення живому менеджеру Zooprofi 👨‍💼\nВідповідь прийде просто сюди (робочі години: 09:00–20:00, тел. ${escapeHtml(STORE_SUPPORT_PHONE)}).`,
      { parseMode: 'HTML' }
    )
    await answer('Передано менеджеру ✓')
    return { handled: true, reason: 'support_escalated' }
  }

  if (data === 'sup:close') {
    if (deps.closeSupport) {
      await deps.closeSupport(chatId)
    }
    await safeClearMarkup(chatId, messageId)
    await deps.api.sendMessage(
      chatId,
      'Радий був допомогти! 🐾 Якщо зʼявляться ще питання — просто напишіть або натисніть «💬 Підтримка».',
      mainMenuKeyboard()
    )
    await answer('Діалог закрито ✓')
    return { handled: true, reason: 'support_closed' }
  }

  // 7. Staff inline actions on support escalation alerts (STRICT DB role check!)
  const supportAdminMatch = data.match(/^sup:(take|adm_close):([^:]+)$/)
  if (supportAdminMatch) {
    const [, actionRaw, ticketId] = supportAdminMatch
    const profile = await deps.findProfileByTelegramUser?.(cq.from.id)
    if (!profile || !['admin', 'manager'].includes(profile.role)) {
      await answer('⛔ Недостатньо прав для керування зверненнями.', true)
      return { handled: true, reason: 'support_admin_forbidden' }
    }
    const action = actionRaw === 'take' ? 'take' : 'close'
    const res = await deps.updateSupportTicketAsStaff?.({
      ticketId,
      actorId: profile.id,
      action,
      actorLabel: profile.full_name ?? 'Менеджер',
      excludeChatId: chatId,
      excludeMessageId: messageId,
    })
    if (!res || !res.ok) {
      if (res?.status) {
        const shortId = escapeHtml(ticketId.slice(0, 8))
        const stateLabel =
          res.status === 'closed'
            ? 'Закрито'
            : res.assigned
              ? 'Вже в роботі'
              : 'Очікує'
        const bodyLines = [
          `🎫 <b>Звернення #${shortId}</b> — <b>${stateLabel}</b>`,
          res.subject ? `Тема: ${escapeHtml(res.subject)}` : '',
        ].filter(Boolean)
        await safeEdit(chatId, messageId, bodyLines.join('\n'), {
          parseMode: 'HTML',
          replyMarkup: buildAdminSupportKeyboard(
            ticketId,
            siteUrl,
            res.status === 'closed',
            Boolean(res.assigned)
          ),
        })
      }
      await answer(res?.error ?? 'Не вдалося оновити звернення.', true)
      return { handled: true, reason: 'support_admin_failed' }
    }
    const actorName = escapeHtml(profile.full_name ?? 'Менеджер')
    const shortId = escapeHtml(ticketId.slice(0, 8))
    const stateLabel = action === 'take' ? 'Взято в роботу' : 'Закрито'
    const bodyLines = [
      `🎫 <b>Звернення #${shortId}</b> — <b>${stateLabel}</b> (${actorName})`,
      res.subject ? `Тема: ${escapeHtml(res.subject)}` : '',
      action === 'take' ? 'Напишіть відповідь просто сюди — я передам її клієнту.' : '',
    ].filter(Boolean)
    await safeEdit(chatId, messageId, bodyLines.join('\n'), {
      parseMode: 'HTML',
      replyMarkup: buildAdminSupportKeyboard(ticketId, siteUrl, action === 'close', action === 'take'),
    })
    await answer(`${stateLabel} ✓`)
    return { handled: true, reason: action === 'take' ? 'support_taken' : 'support_admin_closed' }
  }

  await answer()
  return { handled: false, reason: 'unknown_callback' }
}

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  deps: TelegramHandlerDeps
): Promise<{ handled: boolean; reason?: string }> {
  const isFresh = await deps.claimUpdateId(update.update_id)
  if (!isFresh) {
    return { handled: false, reason: 'duplicate_update' }
  }

  if (update.callback_query) {
    return handleCallbackQuery(update, deps)
  }

  const msg = update.message
  if (!msg || !msg.from) {
    return { handled: false, reason: 'no_message' }
  }

  const chatId = msg.chat.id
  const from = msg.from
  const text = (msg.text ?? '').trim()
  const media: TelegramSupportMedia | null = msg.animation?.file_id
    ? {
        kind: 'animation',
        fileId: msg.animation.file_id,
        caption: msg.caption?.trim() || undefined,
      }
    : msg.sticker?.file_id
      ? { kind: 'sticker', fileId: msg.sticker.file_id, emoji: msg.sticker.emoji }
      : null
  const siteUrl = deps.siteUrl ?? 'https://zooprofi.ua'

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

    // Direct /start without token: show menu if already linked, otherwise request contact
    const existingProfile = await deps.findProfileByTelegramUser?.(from.id)
    if (existingProfile) {
      await deps.api.sendMessage(
        chatId,
        `З поверненням${existingProfile.full_name ? `, ${existingProfile.full_name}` : ''}! 🐾\nОберіть дію в меню нижче.`,
        mainMenuKeyboard()
      )
      return { handled: true, reason: 'direct_start_linked' }
    }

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
          mainMenuKeyboard()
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
        mainMenuKeyboard()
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

    const greeting = reg.created
      ? `🎉 Реєстрацію завершено! Номер ${formatPhoneDisplay(phone)} підтверджено.`
      : `✅ Номер ${formatPhoneDisplay(phone)} підтверджено та привʼязано до вашого акаунта.`

    await deps.api.sendMessage(chatId, greeting, mainMenuKeyboard())
    const siteBtn = optionalUrlButton('🛒 Відкрити Zooprofi', siteUrl)
    if (siteBtn.length > 0) {
      await deps.api.sendMessage(chatId, 'Перейти до магазину Zooprofi:', {
        inline_keyboard: [siteBtn],
      })
    }
    return { handled: true, reason: 'direct_registered' }
  }

  // 4. Customer order commands
  if (/^\/orders\b/i.test(text) || text === '📦 Мої замовлення') {
    return handleOrdersList(chatId, from.id, deps)
  }

  const orderLookupMatch = text.match(/^\/order\s+(\S+)/i)
  if (orderLookupMatch) {
    const profile = await deps.findProfileByTelegramUser?.(from.id)
    if (!profile) {
      await deps.api.sendMessage(
        chatId,
        'Спочатку авторизуйтесь кнопкою нижче 👇',
        requestContactKeyboard()
      )
      return { handled: true, reason: 'order_lookup_unlinked' }
    }
    const order = await deps.findUserOrderByShortId?.(profile.id, orderLookupMatch[1])
    if (!order) {
      await deps.api.sendMessage(
        chatId,
        'Замовлення з таким номером не знайдено серед ваших замовлень.'
      )
      return { handled: true, reason: 'order_lookup_missing' }
    }
    await deps.api.sendMessage(chatId, formatCustomerOrderDetail(order), {
      parseMode: 'HTML',
      replyMarkup: buildOrderCustomerKeyboard(order.id, siteUrl, order.status === 'pending'),
    })
    return { handled: true, reason: 'order_lookup_found' }
  }

  // 4b. Personalized promotions & bonuses
  if (/^\/(promos|bonuses)\b/i.test(text) || text === '🎁 Мої акції') {
    const profile = await deps.findProfileByTelegramUser?.(from.id)
    if (!profile) {
      await deps.api.sendMessage(
        chatId,
        'Щоб переглянути персональні акції та бонуси, підтвердіть номер телефону кнопкою нижче 👇',
        requestContactKeyboard()
      )
      return { handled: true, reason: 'promos_unlinked' }
    }
    const view = await buildPromosView(profile, deps)
    await deps.api.sendMessage(chatId, view.text, {
      parseMode: 'HTML',
      replyMarkup: view.replyMarkup,
    })
    return { handled: true, reason: 'promos_listed' }
  }

  // 5. Notification settings
  if (/^\/notifications\b/i.test(text) || text === '🔔 Сповіщення') {
    const profile = await deps.findProfileByTelegramUser?.(from.id)
    if (!profile) {
      await deps.api.sendMessage(
        chatId,
        'Спочатку авторизуйтесь через /start, щоб керувати сповіщеннями.',
        requestContactKeyboard()
      )
      return { handled: true, reason: 'notif_unlinked' }
    }
    const rendered = buildNotificationsMessage(profile)
    await deps.api.sendMessage(chatId, rendered.text, {
      parseMode: 'HTML',
      replyMarkup: rendered.replyMarkup,
    })
    return { handled: true, reason: 'notifications_shown' }
  }

  // 5b. Support command / button
  if (/^\/support\b/i.test(text) || text === '💬 Підтримка') {
    const profile = await deps.findProfileByTelegramUser?.(from.id)
    await deps.openSupportChat?.({
      chatId,
      telegramUserId: from.id,
      telegramUsername: from.username ?? null,
      userId: profile?.id ?? null,
    })
    const welcomeSent = await deps.api.sendMessage(
      chatId,
      [
        '<b>💬 Підтримка Zooprofi</b>',
        '',
        'Напишіть ваше питання — я допоможу з графіком і адресами магазинів, доставкою, наявністю й цінами товарів або статусом замовлення.',
        'Якщо потрібна допомога людини — натисніть «Покликати оператора».',
      ].join('\n'),
      {
        parseMode: 'HTML',
        replyMarkup: {
          inline_keyboard: [
            [
              { text: '👨‍💼 Покликати оператора', callback_data: 'sup:escalate' },
              { text: '✔️ Закрити', callback_data: 'sup:close' },
            ],
          ],
        },
      }
    )
    await deps.trackCustomerPrompt?.({
      chatId,
      messageId: welcomeSent && typeof welcomeSent.message_id === 'number' ? welcomeSent.message_id : null,
    })
    return { handled: true, reason: 'support_opened' }
  }

  // 6. Help
  if (/^\/help\b/i.test(text) || text === 'ℹ️ Допомога') {
    const helpBtn = optionalUrlButton('🛒 Відкрити Zooprofi', siteUrl)
    await deps.api.sendMessage(
      chatId,
      [
        '<b>🐾 Zooprofi — допомога</b>',
        '',
        '• /support — техпідтримка (AI-помічник + менеджер)',
        '• /orders — переглянути останні замовлення',
        '• /order #ID — знайти замовлення за номером',
        '• /promos — мої персональні акції та бонуси',
        '• /notifications — налаштувати сповіщення',
        '• /cancel — скасувати поточну дію',
        '',
        `Телефон підтримки: ${escapeHtml(STORE_SUPPORT_PHONE)}`,
        `Каталог та контакти магазинів: ${escapeHtml(siteUrl)}`,
      ].join('\n'),
      {
        parseMode: 'HTML',
        ...(helpBtn.length > 0 ? { replyMarkup: { inline_keyboard: [helpBtn] } } : {}),
      }
    )
    return { handled: true, reason: 'help_shown' }
  }

  // 7. Plain text & media routing: protect awaiting_contact phone verification first,
  // then forward manager replies, customer GIFs/stickers in human chats, or AI support.
  if (text || media) {
    const awaiting = await deps.findAwaitingTokenByTelegramUser(from.id)
    if (awaiting) {
      await deps.api.sendMessage(
        chatId,
        'Для підтвердження номера не можна вводити текст вручну — натисніть кнопку «📱 Поділитися номером телефону» під полем вводу або надішліть /cancel.',
        requestContactKeyboard()
      )
      return { handled: true, reason: 'plain_text_prompted' }
    }

    const linked = await deps.findProfileByTelegramUser?.(from.id)
    if (
      linked &&
      ['admin', 'manager'].includes(linked.role) &&
      deps.forwardStaffSupportReply &&
      (media || !looksLikePhoneEntry(text))
    ) {
      const fwd = await deps.forwardStaffSupportReply({
        staffUserId: linked.id,
        ...(text ? { text } : {}),
        ...(media ? { media } : {}),
      })
      if (fwd) {
        const label =
          media?.kind === 'animation'
            ? 'GIF надіслано клієнту'
            : media?.kind === 'sticker'
              ? 'Стікер надіслано клієнту'
              : 'Відповідь надіслано клієнту'
        await deps.api.sendMessage(
          chatId,
          fwd.ok
            ? `✅ ${label} (звернення #${escapeHtml(fwd.ticketId.slice(0, 8))}).`
            : `⚠️ Не вдалося надіслати відповідь: ${escapeHtml(fwd.error)}`,
          { parseMode: 'HTML' }
        )
        return {
          handled: true,
          reason: fwd.ok ? 'support_staff_replied' : 'support_staff_reply_failed',
        }
      }
    }

    if (media) {
      const fwdRes = deps.forwardCustomerSupportMedia
        ? await deps.forwardCustomerSupportMedia({
            chatId,
            telegramUserId: from.id,
            telegramUsername: from.username ?? null,
            userId: linked?.id ?? null,
            media,
          })
        : { forwarded: false }

      const kindLabel = media.kind === 'animation' ? 'GIF' : 'Стікер'
      const buttons = fwdRes.forwarded
        ? [{ text: '✔️ Вирішено', callback_data: 'sup:close' }]
        : [
            { text: '👨‍💼 Покликати оператора', callback_data: 'sup:escalate' },
            { text: '✔️ Вирішено', callback_data: 'sup:close' },
          ]
      const replySent = await deps.api.sendMessage(
        chatId,
        fwdRes.forwarded
          ? `${kindLabel} передано менеджеру.`
          : 'GIF і стікери передаються лише в діалозі з менеджером — напишіть питання текстом або натисніть «Покликати оператора».',
        { parseMode: 'HTML', replyMarkup: { inline_keyboard: [buttons] } }
      )
      if (fwdRes.ticketId) {
        await deps.trackCustomerPrompt?.({
          ticketId: fwdRes.ticketId,
          chatId,
          messageId: replySent && typeof replySent.message_id === 'number' ? replySent.message_id : null,
        })
      }
      return { handled: true, reason: fwdRes.forwarded ? 'support_media_forwarded' : 'support_media_hint' }
    }

    const activeTicket =
      !linked && deps.hasActiveSupportTicket ? await deps.hasActiveSupportTicket(chatId) : false

    if ((linked || activeTicket) && deps.handleSupportMessage && !looksLikePhoneEntry(text)) {
      const supRes = await deps.handleSupportMessage({
        chatId,
        telegramUserId: from.id,
        telegramUsername: from.username ?? null,
        userId: linked?.id ?? null,
        text,
      })

      const buttons: Array<{ text: string; callback_data: string }> = []
      if (supRes.needsEscalationButton) {
        buttons.push({ text: '👨‍💼 Покликати оператора', callback_data: 'sup:escalate' })
      }
      buttons.push({ text: '✔️ Вирішено', callback_data: 'sup:close' })

      const supSent = await deps.api.sendMessage(chatId, escapeHtml(supRes.replyText), {
        parseMode: 'HTML',
        disableWebPagePreview: true,
        replyMarkup: { inline_keyboard: [buttons] },
      })
      await deps.trackCustomerPrompt?.({
        ticketId: supRes.ticketId,
        chatId,
        messageId: supSent && typeof supSent.message_id === 'number' ? supSent.message_id : null,
      })
      return { handled: true, reason: `support_${supRes.mode}` }
    }

    if (linked) {
      await deps.api.sendMessage(
        chatId,
        'Оберіть дію в меню нижче або скористайтесь командами /support, /orders, /notifications, /help.',
        mainMenuKeyboard()
      )
      return { handled: true, reason: 'menu_hint' }
    }

    await deps.api.sendMessage(
      chatId,
      'Для підтвердження номера натисніть кнопку «📱 Поділитися номером телефону» під полем вводу. Якщо у вас питання про магазин чи товар — надішліть /support.',
      requestContactKeyboard()
    )
    return { handled: true, reason: 'plain_text_prompted' }
  }

  return { handled: false, reason: 'ignored' }
}
