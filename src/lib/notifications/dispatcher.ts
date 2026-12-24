import type { SupabaseClient } from '@supabase/supabase-js'
import { createTelegramApiClient, type TelegramApiClient } from '../telegram/api'
import {
  buildAdminOrderKeyboard,
  buildAdminSupportKeyboard,
  buildOrderCustomerKeyboard,
  buildPersonalPromoKeyboard,
  formatAdminNewOrderMessage,
  formatAdminOrderCancelledMessage,
  formatAdminOrderUpdatedMessage,
  formatAdminSupportEscalationMessage,
  formatAdminSupportUserMessage,
  formatLowStockMessage,
  formatOrderCreatedCustomerMessage,
  formatOrderStatusCustomerMessage,
  formatPersonalPromoMessage,
  parseAdminChatIds,
  type LowStockItem,
  type OrderNotificationData,
  type PersonalPromoNotificationData,
} from './templates'

interface NotificationRow {
  id: string
  channel: 'telegram' | 'sms'
  event_type: string
  recipient_user_id: string | null
  recipient_chat_id: number | null
  order_id: string | null
  payload: Record<string, unknown>
  attempts: number
}

export async function resolveAdminChatIds(admin: SupabaseClient): Promise<number[]> {
  const ids = new Set<number>(parseAdminChatIds(process.env.TELEGRAM_ADMIN_CHAT_ID))

  const { data: staff } = await admin
    .from('profiles')
    .select('telegram_user_id')
    .in('role', ['admin', 'manager'])
    .eq('telegram_staff_alerts', true)
    .not('telegram_user_id', 'is', null)

  for (const row of staff ?? []) {
    if (typeof row.telegram_user_id === 'number' && Number.isInteger(row.telegram_user_id)) {
      ids.add(row.telegram_user_id)
    }
  }

  return Array.from(ids)
}

function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/$/, '')
}

export async function enqueueAdminNewOrderNotifications(
  admin: SupabaseClient,
  order: OrderNotificationData,
  lowStockItems: LowStockItem[] = []
): Promise<void> {
  const chatIds = await resolveAdminChatIds(admin)
  if (chatIds.length === 0) return

  const rows: Array<Record<string, unknown>> = []

  for (const chatId of chatIds) {
    rows.push({
      channel: 'telegram',
      event_type: 'admin_new_order',
      dedupe_key: `admin_new_order:${order.id}:${chatId}`,
      recipient_chat_id: chatId,
      order_id: order.id,
      payload: order as unknown as Record<string, unknown>,
      status: 'pending',
    })

    if (lowStockItems.length > 0) {
      rows.push({
        channel: 'telegram',
        event_type: 'admin_low_stock',
        dedupe_key: `admin_low_stock:${order.id}:${chatId}`,
        recipient_chat_id: chatId,
        order_id: order.id,
        payload: { items: lowStockItems },
        status: 'pending',
      })
    }
  }

  await admin.from('notification_log').upsert(rows, {
    onConflict: 'dedupe_key',
    ignoreDuplicates: true,
  })
}

export async function enqueueAdminOrderEventNotification(
  admin: SupabaseClient,
  params: {
    eventType: 'admin_order_cancelled' | 'admin_order_updated'
    orderId: string
    dedupeSuffix: string
    payload: Record<string, unknown>
  }
): Promise<void> {
  const chatIds = await resolveAdminChatIds(admin)
  if (chatIds.length === 0) return

  const rows = chatIds.map((chatId) => ({
    channel: 'telegram',
    event_type: params.eventType,
    dedupe_key: `${params.eventType}:${params.orderId}:${params.dedupeSuffix}:${chatId}`,
    recipient_chat_id: chatId,
    order_id: params.orderId,
    payload: params.payload,
    status: 'pending',
  }))

  await admin.from('notification_log').upsert(rows, {
    onConflict: 'dedupe_key',
    ignoreDuplicates: true,
  })
}

export async function enqueuePersonalPromoNotification(
  admin: SupabaseClient,
  params: PersonalPromoNotificationData & { userId: string }
): Promise<boolean> {
  const { data: profile } = await admin
    .from('profiles')
    .select('telegram_user_id, telegram_promo_opt_in, personal_promo_enabled')
    .eq('id', params.userId)
    .maybeSingle()

  if (
    !profile?.telegram_user_id ||
    profile.personal_promo_enabled === false ||
    profile.telegram_promo_opt_in === false
  ) {
    return false
  }

  const { error } = await admin.from('notification_log').upsert(
    {
      channel: 'telegram',
      event_type: 'personal_promo_granted',
      dedupe_key: `personal_promo:${params.promoId}:${params.userId}`,
      recipient_user_id: params.userId,
      recipient_chat_id: Number(profile.telegram_user_id),
      order_id: null,
      payload: {
        promoId: params.promoId,
        code: params.code,
        discountType: params.discountType,
        discountValue: params.discountValue,
        minOrderTotal: params.minOrderTotal ?? null,
        expiresAt: params.expiresAt ?? null,
        description: params.description ?? null,
      },
      status: 'pending',
    },
    { onConflict: 'dedupe_key', ignoreDuplicates: true }
  )

  return !error
}

function renderNotification(
  row: NotificationRow,
  siteUrl: string
): { text: string; replyMarkup?: ReturnType<typeof buildOrderCustomerKeyboard> } | null {
  const p = row.payload ?? {}

  switch (row.event_type) {
    case 'order_created': {
      if (!row.order_id) return null
      const order: OrderNotificationData = {
        id: row.order_id,
        status: String(p.new_status ?? 'pending'),
        total: Number(p.total ?? 0),
        currency: typeof p.currency === 'string' ? p.currency : 'UAH',
        items: Array.isArray(p.items) ? (p.items as OrderNotificationData['items']) : undefined,
        shipping_address: (p.shipping_address as Record<string, string> | undefined) ?? undefined,
      }
      return {
        text: formatOrderCreatedCustomerMessage(order),
        replyMarkup: buildOrderCustomerKeyboard(
          row.order_id,
          siteUrl,
          order.status === 'pending'
        ),
      }
    }
    case 'order_status_changed': {
      if (!row.order_id) return null
      const newStatus = String(p.new_status ?? 'pending')
      return {
        text: formatOrderStatusCustomerMessage({
          orderId: row.order_id,
          oldStatus: typeof p.old_status === 'string' ? p.old_status : null,
          newStatus,
          total: typeof p.total === 'number' ? p.total : undefined,
          currency: typeof p.currency === 'string' ? p.currency : 'UAH',
          note: typeof p.note === 'string' ? p.note : null,
        }),
        replyMarkup: buildOrderCustomerKeyboard(row.order_id, siteUrl, newStatus === 'pending'),
      }
    }
    case 'admin_new_order': {
      if (!row.order_id) return null
      const order: OrderNotificationData = {
        ...(p as unknown as OrderNotificationData),
        id: row.order_id,
      }
      return {
        text: formatAdminNewOrderMessage(order),
        replyMarkup: buildAdminOrderKeyboard(row.order_id, siteUrl, order.status ?? 'pending'),
      }
    }
    case 'admin_order_cancelled': {
      if (!row.order_id) return null
      return {
        text: formatAdminOrderCancelledMessage({
          orderId: row.order_id,
          total: typeof p.total === 'number' ? p.total : undefined,
          currency: typeof p.currency === 'string' ? p.currency : 'UAH',
          customerName: typeof p.customer_name === 'string' ? p.customer_name : null,
          customerPhone: typeof p.customer_phone === 'string' ? p.customer_phone : null,
          reason: typeof p.reason === 'string' ? p.reason : null,
        }),
        replyMarkup: buildAdminOrderKeyboard(row.order_id, siteUrl, 'cancelled'),
      }
    }
    case 'admin_order_updated': {
      if (!row.order_id) return null
      return {
        text: formatAdminOrderUpdatedMessage({
          orderId: row.order_id,
          customerName: typeof p.customer_name === 'string' ? p.customer_name : null,
          customerPhone: typeof p.customer_phone === 'string' ? p.customer_phone : null,
          shippingAddress: (p.shipping_address as Record<string, string> | null | undefined) ?? null,
          notes: typeof p.notes === 'string' ? p.notes : null,
        }),
        replyMarkup: buildAdminOrderKeyboard(row.order_id, siteUrl, 'pending'),
      }
    }
    case 'admin_low_stock': {
      const items = Array.isArray(p.items) ? (p.items as LowStockItem[]) : []
      if (items.length === 0) return null
      return { text: formatLowStockMessage(items) }
    }
    case 'personal_promo_granted': {
      if (typeof p.code !== 'string' || !p.code) return null
      return {
        text: formatPersonalPromoMessage({
          promoId: Number(p.promoId ?? 0),
          code: p.code,
          discountType: String(p.discountType ?? 'percent'),
          discountValue: Number(p.discountValue ?? 0),
          minOrderTotal: typeof p.minOrderTotal === 'number' ? p.minOrderTotal : null,
          expiresAt: typeof p.expiresAt === 'string' ? p.expiresAt : null,
          description: typeof p.description === 'string' ? p.description : null,
        }),
        replyMarkup: buildPersonalPromoKeyboard(siteUrl),
      }
    }
    case 'support_escalation': {
      if (typeof p.ticketId !== 'string' || !p.ticketId) return null
      return {
        text: formatAdminSupportEscalationMessage({
          ticketId: p.ticketId,
          telegramUsername: typeof p.telegramUsername === 'string' ? p.telegramUsername : null,
          subject: typeof p.subject === 'string' ? p.subject : null,
          message: typeof p.message === 'string' ? p.message : '',
          reason: typeof p.reason === 'string' ? p.reason : null,
        }),
        replyMarkup: buildAdminSupportKeyboard(p.ticketId, siteUrl, false),
      }
    }
    case 'support_user_message': {
      if (typeof p.ticketId !== 'string' || !p.ticketId) return null
      return {
        text: formatAdminSupportUserMessage({
          ticketId: p.ticketId,
          telegramUsername: typeof p.telegramUsername === 'string' ? p.telegramUsername : null,
          subject: typeof p.subject === 'string' ? p.subject : null,
          message: typeof p.message === 'string' ? p.message : '',
        }),
        replyMarkup: buildAdminSupportKeyboard(p.ticketId, siteUrl, false),
      }
    }
    default:
      return null
  }
}

export interface DispatchSummary {
  claimed: number
  sent: number
  failed: number
  skipped: number
}

function isPermanentTelegramError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('403') ||
    lower.includes('bot was blocked') ||
    lower.includes('user is deactivated') ||
    lower.includes('chat not found') ||
    lower.includes('bot can\'t initiate conversation')
  )
}

export async function dispatchPendingNotifications(
  admin: SupabaseClient,
  options?: {
    limit?: number
    orderId?: string
    recipientUserId?: string
    api?: TelegramApiClient
  }
): Promise<DispatchSummary> {
  const limit = options?.limit ?? 25
  const summary: DispatchSummary = { claimed: 0, sent: 0, failed: 0, skipped: 0 }

  let api: TelegramApiClient
  try {
    api = options?.api ?? createTelegramApiClient()
  } catch (err) {
    console.warn('dispatchPendingNotifications skipped:', err instanceof Error ? err.message : err)
    return summary
  }

  // Reclaim stale 'sending' rows stuck >5 min due to worker crash/timeout
  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString()
  await admin
    .from('notification_log')
    .update({ status: 'failed', last_error: 'Reclaimed after stale sending timeout' })
    .eq('status', 'sending')
    .lt('claimed_at', staleBefore)
    .lt('attempts', 3)

  let query = admin
    .from('notification_log')
    .select('id, channel, event_type, recipient_user_id, recipient_chat_id, order_id, payload, attempts')
    .eq('channel', 'telegram')
    .in('status', ['pending', 'failed'])
    .lt('attempts', 3)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (options?.orderId) {
    query = query.eq('order_id', options.orderId)
  }
  if (options?.recipientUserId) {
    query = query.eq('recipient_user_id', options.recipientUserId)
  }

  const { data: candidates, error } = await query
  if (error || !candidates || candidates.length === 0) {
    return summary
  }

  const siteUrl = getSiteUrl()

  for (const raw of candidates) {
    const row = raw as NotificationRow
    // Atomically claim row to avoid duplicate sends across concurrent invocations
    const { data: claimed } = await admin
      .from('notification_log')
      .update({
        status: 'sending',
        attempts: row.attempts + 1,
        claimed_at: new Date().toISOString(),
      })
      .eq('id', row.id)
      .in('status', ['pending', 'failed'])
      .select('id')
      .maybeSingle()

    if (!claimed) continue
    summary.claimed += 1

    if (!row.recipient_chat_id) {
      await admin
        .from('notification_log')
        .update({ status: 'skipped', last_error: 'Missing recipient_chat_id' })
        .eq('id', row.id)
      summary.skipped += 1
      continue
    }

    const rendered = renderNotification(row, siteUrl)
    if (!rendered) {
      await admin
        .from('notification_log')
        .update({ status: 'skipped', last_error: `Unsupported event_type: ${row.event_type}` })
        .eq('id', row.id)
      summary.skipped += 1
      continue
    }

    try {
      await api.sendMessage(row.recipient_chat_id, rendered.text, {
        parseMode: 'HTML',
        replyMarkup: rendered.replyMarkup,
        disableWebPagePreview: true,
      })

      await admin
        .from('notification_log')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          last_error: null,
        })
        .eq('id', row.id)
      summary.sent += 1
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const permanent = isPermanentTelegramError(message)
      await admin
        .from('notification_log')
        .update({
          status: permanent ? 'skipped' : 'failed',
          last_error: message.slice(0, 500),
        })
        .eq('id', row.id)
      if (permanent) {
        summary.skipped += 1
      } else {
        summary.failed += 1
      }
    }
  }

  return summary
}
