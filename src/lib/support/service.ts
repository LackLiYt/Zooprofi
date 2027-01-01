import type { SupabaseClient } from '@supabase/supabase-js'
import {
  dispatchPendingNotifications,
  resolveAdminChatIds,
  syncAdminSupportCards,
} from '../notifications/dispatcher'
import { buildAdminSupportKeyboard, escapeHtml } from '../notifications/templates'
import type { TelegramApiClient, TelegramSupportMedia } from '../telegram/api'
import {
  buildSupportLiveContext,
  looksLikeHumanEscalationRequest,
  looksLikeOffTopicOrCodingRequest,
} from './context'
import { buildSupportSystemPrompt, STORE_SUPPORT_PHONE } from './knowledge'
import {
  callOpenRouterSupport,
  getOpenRouterConfig,
  isSupportAiEnabled,
  type OpenRouterChatMessage,
} from './openrouter'

export type SupportTicketStatus = 'ai_active' | 'waiting_human' | 'human_active' | 'closed'

export interface SupportTicketRow {
  id: string
  telegram_chat_id: number
  telegram_user_id: number
  telegram_username: string | null
  user_id: string | null
  status: SupportTicketStatus
  assigned_to: string | null
  subject: string | null
  escalation_reason: string | null
  ai_turns: number
  last_customer_prompt_message_id?: number | null
  last_message_at: string
  closed_at: string | null
  created_at: string
  updated_at: string
}

export interface HandleSupportMessageResult {
  ticketId: string
  mode: 'ai_replied' | 'escalated' | 'forwarded_to_human' | 'rate_limited' | 'too_long' | 'off_topic'
  replyText: string
  needsEscalationButton: boolean
}

const MAX_MESSAGE_LENGTH = 600
const HISTORY_LIMIT = 8
export const SUPPORT_AUTO_CLOSE_MS = 2 * 60 * 60_000

/**
 * Clears inline buttons on the ticket's previous customer prompt and records the new prompt message ID.
 * Guarantees at most one active "Вирішено" / "Покликати оператора" button stays in the chat.
 */
export async function syncCustomerPromptMessage(
  admin: SupabaseClient,
  api: TelegramApiClient | undefined,
  params: {
    ticketId: string
    chatId: number
    previousMessageId?: number | null
    nextMessageId?: number | null
  }
): Promise<void> {
  let prevId = params.previousMessageId
  if (prevId === undefined) {
    const { data } = await admin
      .from('support_tickets')
      .select('last_customer_prompt_message_id')
      .eq('id', params.ticketId)
      .maybeSingle()
    prevId =
      typeof data?.last_customer_prompt_message_id === 'number'
        ? data.last_customer_prompt_message_id
        : null
  }

  const nextId = typeof params.nextMessageId === 'number' ? params.nextMessageId : null
  if (prevId && prevId !== nextId && api?.editMessageReplyMarkup) {
    try {
      await api.editMessageReplyMarkup(params.chatId, prevId, { inline_keyboard: [] })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('message is not modified')) {
        console.error('syncCustomerPromptMessage clear error:', msg)
      }
    }
  }

  await admin
    .from('support_tickets')
    .update({ last_customer_prompt_message_id: nextId })
    .eq('id', params.ticketId)
}

export async function closeStaleSupportTickets(
  admin: SupabaseClient,
  options?: { chatId?: number; nowMs?: number; api?: TelegramApiClient }
): Promise<number> {
  const nowMs = options?.nowMs ?? Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const cutoffIso = new Date(nowMs - SUPPORT_AUTO_CLOSE_MS).toISOString()

  let query = admin
    .from('support_tickets')
    .update({ status: 'closed', closed_at: nowIso })
    .in('status', ['ai_active', 'waiting_human', 'human_active'])
    .lt('last_message_at', cutoffIso)

  if (options?.chatId !== undefined) {
    query = query.eq('telegram_chat_id', options.chatId)
  }

  const { data, error } = await query.select(
    'id, telegram_user_id, telegram_chat_id, last_customer_prompt_message_id'
  )
  if (error || !data || data.length === 0) return 0

  await admin.from('support_messages').insert(
    data.map((row) => ({
      ticket_id: row.id,
      telegram_user_id: row.telegram_user_id,
      sender_type: 'system',
      body: 'Звернення автоматично закрито після 2 годин неактивності.',
    }))
  )

  for (const row of data) {
    if (options?.api && typeof row.last_customer_prompt_message_id === 'number') {
      await syncCustomerPromptMessage(admin, options.api, {
        ticketId: row.id,
        chatId: Number(row.telegram_chat_id),
        previousMessageId: row.last_customer_prompt_message_id,
        nextMessageId: null,
      })
    }
    try {
      await syncAdminSupportCards(admin, {
        ticketId: row.id,
        closed: true,
        assigned: false,
        stateLabel: 'Автоматично закрито',
      })
    } catch (err) {
      console.error('closeStaleSupportTickets sync cards error:', err)
    }
  }

  return data.length
}

const RATE_LIMIT_LINKED = { tenMin: 10, day: 30 }
const RATE_LIMIT_GUEST = { tenMin: 5, day: 15 }

export async function getActiveSupportTicketByChat(
  admin: SupabaseClient,
  chatId: number
): Promise<SupportTicketRow | null> {
  const { data } = await admin
    .from('support_tickets')
    .select('*')
    .eq('telegram_chat_id', chatId)
    .in('status', ['ai_active', 'waiting_human', 'human_active'])
    .order('last_message_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const ticket = (data as SupportTicketRow | null) ?? null
  if (!ticket) return null

  const lastActivityMs = Date.parse(ticket.last_message_at)
  if (Number.isFinite(lastActivityMs) && Date.now() - lastActivityMs >= SUPPORT_AUTO_CLOSE_MS) {
    await closeStaleSupportTickets(admin, { chatId })
    return null
  }

  return ticket
}

export async function openOrGetActiveSupportTicket(
  admin: SupabaseClient,
  params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    subject?: string | null
    initialStatus?: SupportTicketStatus
  }
): Promise<SupportTicketRow> {
  const existing = await getActiveSupportTicketByChat(admin, params.chatId)
  if (existing) {
    if (!existing.user_id && params.userId) {
      await admin
        .from('support_tickets')
        .update({ user_id: params.userId })
        .eq('id', existing.id)
      return { ...existing, user_id: params.userId }
    }
    return existing
  }

  const { data, error } = await admin
    .from('support_tickets')
    .insert({
      telegram_chat_id: params.chatId,
      telegram_user_id: params.telegramUserId,
      telegram_username: params.telegramUsername,
      user_id: params.userId ?? null,
      status: params.initialStatus ?? 'ai_active',
      subject: params.subject?.trim().slice(0, 120) || null,
      last_message_at: new Date().toISOString(),
    })
    .select('*')
    .single()

  if (error) {
    // Handle concurrent insert hitting partial unique index
    const retried = await getActiveSupportTicketByChat(admin, params.chatId)
    if (retried) return retried
    throw new Error(`support_tickets insert failed: ${error.message}`)
  }

  return data as SupportTicketRow
}

async function checkAiRateLimit(
  admin: SupabaseClient,
  telegramUserId: number,
  isLinked: boolean
): Promise<boolean> {
  const limits = isLinked ? RATE_LIMIT_LINKED : RATE_LIMIT_GUEST
  const now = Date.now()
  const tenMinAgo = new Date(now - 10 * 60_000).toISOString()
  const dayAgo = new Date(now - 24 * 60 * 60_000).toISOString()

  const [recentRes, dayRes] = await Promise.all([
    admin
      .from('support_messages')
      .select('id', { count: 'exact', head: true })
      .eq('sender_type', 'ai')
      .eq('telegram_user_id', telegramUserId)
      .gte('created_at', tenMinAgo),
    admin
      .from('support_messages')
      .select('id', { count: 'exact', head: true })
      .eq('sender_type', 'ai')
      .eq('telegram_user_id', telegramUserId)
      .gte('created_at', dayAgo),
  ])

  const recentCount = recentRes.count ?? 0
  const dayCount = dayRes.count ?? 0
  return recentCount < limits.tenMin && dayCount < limits.day
}

function describeMedia(media: TelegramSupportMedia): string {
  if (media.kind === 'animation') {
    const caption = media.caption?.trim().slice(0, 500)
    return caption ? `[GIF] ${caption}` : '[GIF]'
  }
  return media.emoji ? `[Стікер ${media.emoji}]` : '[Стікер]'
}

async function resolveSupportStaffChatIds(
  admin: SupabaseClient,
  ticket: SupportTicketRow,
  eventType: 'support_escalation' | 'support_user_message'
): Promise<number[]> {
  if (eventType === 'support_user_message' && ticket.status === 'human_active' && ticket.assigned_to) {
    const { data: owner } = await admin
      .from('profiles')
      .select('telegram_user_id')
      .eq('id', ticket.assigned_to)
      .maybeSingle()
    if (typeof owner?.telegram_user_id === 'number' && Number.isInteger(owner.telegram_user_id)) {
      return [owner.telegram_user_id]
    }
  }
  return resolveAdminChatIds(admin)
}

async function resolveCustomerDisplayName(
  admin: SupabaseClient,
  userId: string | null | undefined
): Promise<string | null> {
  if (!userId) return null
  const { data: profile } = await admin
    .from('profiles')
    .select('full_name, first_name, last_name, middle_name')
    .eq('id', userId)
    .maybeSingle()
  const parts = [profile?.last_name, profile?.first_name, profile?.middle_name]
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => p.trim())
  return profile?.full_name?.trim() || (parts.length > 0 ? parts.join(' ') : null)
}

async function enqueueSupportStaffAlert(
  admin: SupabaseClient,
  params: {
    eventType: 'support_escalation' | 'support_user_message'
    ticket: SupportTicketRow
    message: string
    reason?: string | null
    dedupeBucket: string
    api?: TelegramApiClient
  }
): Promise<void> {
  try {
    // Route active-ticket follow-ups only to the assigned manager; fall back to all admins if unlinked.
    const chatIds = await resolveSupportStaffChatIds(admin, params.ticket, params.eventType)
    if (chatIds.length === 0) return

    const customerName = await resolveCustomerDisplayName(admin, params.ticket.user_id)

    const rows = chatIds.map((chatId) => ({
      channel: 'telegram',
      event_type: params.eventType,
      dedupe_key: `${params.eventType}:${params.ticket.id}:${params.dedupeBucket}:${chatId}`,
      recipient_chat_id: chatId,
      order_id: null,
      payload: {
        ticketId: params.ticket.id,
        customerName,
        telegramUsername: params.ticket.telegram_username,
        subject: params.ticket.subject,
        message: params.message.slice(0, 600),
        reason: params.reason ?? null,
        status: params.ticket.status,
      },
      status: 'pending',
    }))

    await admin.from('notification_log').upsert(rows, {
      onConflict: 'dedupe_key',
      ignoreDuplicates: true,
    })

    await dispatchPendingNotifications(admin, { limit: 25, api: params.api })
  } catch (err) {
    console.error('enqueueSupportStaffAlert error:', err)
  }
}

export async function escalateSupportTicket(
  admin: SupabaseClient,
  params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    reason: string
    lastUserMessage?: string
    api?: TelegramApiClient
  }
): Promise<SupportTicketRow> {
  const ticket = await openOrGetActiveSupportTicket(admin, {
    chatId: params.chatId,
    telegramUserId: params.telegramUserId,
    telegramUsername: params.telegramUsername,
    userId: params.userId,
    subject: params.lastUserMessage ?? 'Запит на оператора',
    initialStatus: 'waiting_human',
  })

  const { data: updated } = await admin
    .from('support_tickets')
    .update({
      status: ticket.status === 'human_active' ? 'human_active' : 'waiting_human',
      escalation_reason: params.reason.slice(0, 200),
      last_message_at: new Date().toISOString(),
    })
    .eq('id', ticket.id)
    .select('*')
    .maybeSingle()

  const nextTicket = (updated as SupportTicketRow | null) ?? {
    ...ticket,
    status: 'waiting_human',
    escalation_reason: params.reason,
  }

  await admin.from('support_messages').insert({
    ticket_id: nextTicket.id,
    telegram_user_id: params.telegramUserId,
    sender_type: 'system',
    body: `Звернення передано менеджеру (${params.reason.slice(0, 160)})`,
  })

  await enqueueSupportStaffAlert(admin, {
    eventType: 'support_escalation',
    ticket: nextTicket,
    message: params.lastUserMessage ?? nextTicket.subject ?? 'Клієнт просить живого оператора',
    reason: params.reason,
    dedupeBucket: 'esc',
    api: params.api,
  })

  return nextTicket
}

export async function closeSupportTicketByUser(
  admin: SupabaseClient,
  chatId: number,
  api?: TelegramApiClient
): Promise<boolean> {
  const active = await getActiveSupportTicketByChat(admin, chatId)
  if (!active) return false

  await admin
    .from('support_tickets')
    .update({
      status: 'closed',
      closed_at: new Date().toISOString(),
      last_message_at: new Date().toISOString(),
    })
    .eq('id', active.id)

  await admin.from('support_messages').insert({
    ticket_id: active.id,
    telegram_user_id: active.telegram_user_id,
    sender_type: 'system',
    body: 'Діалог закрито клієнтом у Telegram.',
  })

  await syncCustomerPromptMessage(admin, api, {
    ticketId: active.id,
    chatId,
    previousMessageId: active.last_customer_prompt_message_id ?? null,
    nextMessageId: null,
  })

  try {
    await syncAdminSupportCards(admin, {
      ticketId: active.id,
      closed: true,
      assigned: Boolean(active.assigned_to),
      stateLabel: 'Закрито клієнтом',
      subject: active.subject,
    })
  } catch (err) {
    console.error('closeSupportTicketByUser sync cards error:', err)
  }

  return true
}

export async function updateSupportTicketByStaff(
  admin: SupabaseClient,
  params: {
    ticketId: string
    actorId: string
    action: 'take' | 'close'
  }
): Promise<
  | { ok: true; ticket: SupportTicketRow }
  | { ok: false; error: string; ticket?: SupportTicketRow }
> {
  const nowIso = new Date().toISOString()

  if (params.action === 'take') {
    const [{ data: ticketOwner }, { data: actor }] = await Promise.all([
      admin
        .from('support_tickets')
        .select('user_id, telegram_user_id')
        .eq('id', params.ticketId)
        .maybeSingle(),
      admin
        .from('profiles')
        .select('telegram_user_id')
        .eq('id', params.actorId)
        .maybeSingle(),
    ])
    if (!ticketOwner) return { ok: false, error: 'Звернення не знайдено.' }

    const sameUser = Boolean(ticketOwner.user_id && ticketOwner.user_id === params.actorId)
    const sameTelegram = Boolean(
      actor?.telegram_user_id &&
        Number(ticketOwner.telegram_user_id) === Number(actor.telegram_user_id)
    )
    if (sameUser || sameTelegram) {
      return { ok: false, error: 'Не можна взяти в роботу власне звернення.' }
    }
  }

  // Atomic conditional update prevents two admins from claiming or closing the same ticket concurrently.
  const baseUpdate =
    params.action === 'take'
      ? admin
          .from('support_tickets')
          .update({
            status: 'human_active',
            assigned_to: params.actorId,
            last_message_at: nowIso,
          })
          .eq('id', params.ticketId)
          .in('status', ['waiting_human', 'ai_active'])
          .is('assigned_to', null)
      : admin
          .from('support_tickets')
          .update({
            status: 'closed',
            closed_at: nowIso,
            last_message_at: nowIso,
          })
          .eq('id', params.ticketId)
          .neq('status', 'closed')

  const { data: updated, error } = await baseUpdate.select('*').maybeSingle()
  if (error) return { ok: false, error: error.message }

  if (!updated) {
    const { data: existing } = await admin
      .from('support_tickets')
      .select('*')
      .eq('id', params.ticketId)
      .maybeSingle()

    if (!existing) return { ok: false, error: 'Звернення не знайдено.' }
    const ticket = existing as SupportTicketRow

    if (ticket.status === 'closed') {
      return { ok: false, error: 'Звернення вже закрите.', ticket }
    }
    if (params.action === 'take') {
      if (ticket.assigned_to === params.actorId) {
        return { ok: false, error: 'Це звернення вже у вашій роботі.', ticket }
      }
      if (ticket.assigned_to) {
        const { data: owner } = await admin
          .from('profiles')
          .select('full_name')
          .eq('id', ticket.assigned_to)
          .maybeSingle()
        const who = owner?.full_name?.trim()
        return {
          ok: false,
          error: who ? `Звернення вже взяв(ла) ${who}.` : 'Звернення вже взяв інший менеджер.',
          ticket,
        }
      }
    }
    return { ok: false, error: 'Звернення вже оновив інший менеджер.', ticket }
  }

  await admin.from('support_messages').insert({
    ticket_id: params.ticketId,
    sender_type: 'system',
    sender_user_id: params.actorId,
    body:
      params.action === 'take'
        ? 'Менеджер взяв звернення в роботу.'
        : 'Звернення закрито менеджером.',
  })

  return { ok: true, ticket: updated as SupportTicketRow }
}

/**
 * Forwards a staff member's Telegram reply (text, GIF, or sticker) to their most recently active assigned ticket.
 * Returns null when the staff member has no active assigned ticket.
 */
export async function replyToAssignedSupportTicketFromStaff(
  admin: SupabaseClient,
  api: TelegramApiClient,
  params: { staffUserId: string; text?: string; media?: TelegramSupportMedia }
): Promise<{ ok: true; ticketId: string } | { ok: false; error: string } | null> {
  const { data: ticket } = await admin
    .from('support_tickets')
    .select('id, telegram_chat_id, last_message_at, last_customer_prompt_message_id')
    .eq('status', 'human_active')
    .eq('assigned_to', params.staffUserId)
    .order('last_message_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!ticket) return null

  const lastActivityMs = Date.parse(String(ticket.last_message_at))
  if (Number.isFinite(lastActivityMs) && Date.now() - lastActivityMs >= SUPPORT_AUTO_CLOSE_MS) {
    await closeStaleSupportTickets(admin, { chatId: Number(ticket.telegram_chat_id), api })
    return null
  }

  const targetChatId = Number(ticket.telegram_chat_id)
  const closeMarkup = {
    inline_keyboard: [[{ text: '✔️ Питання вирішено', callback_data: 'sup:close' }]],
  }

  let bodyForDb = ''
  let sentRes: { message_id?: number } | void
  try {
    if (params.media?.kind === 'animation') {
      if (!api.sendAnimation) return { ok: false, error: 'Надсилання GIF тимчасово недоступне.' }
      const captionText = params.media.caption?.trim().slice(0, 800)
      const caption = captionText
        ? `<b>👨‍💼 Підтримка Zooprofi:</b>\n${escapeHtml(captionText)}`
        : '<b>👨‍💼 Підтримка Zooprofi</b>'
      sentRes = await api.sendAnimation(targetChatId, params.media.fileId, {
        caption,
        parseMode: 'HTML',
        replyMarkup: closeMarkup,
      })
      bodyForDb = describeMedia(params.media)
    } else if (params.media?.kind === 'sticker') {
      if (!api.sendSticker) return { ok: false, error: 'Надсилання стікерів тимчасово недоступне.' }
      sentRes = await api.sendSticker(targetChatId, params.media.fileId, {
        replyMarkup: closeMarkup,
      })
      bodyForDb = describeMedia(params.media)
    } else {
      const cleanText = (params.text ?? '').trim().slice(0, 3500)
      if (!cleanText) return null
      sentRes = await api.sendMessage(
        targetChatId,
        `<b>👨‍💼 Підтримка Zooprofi:</b>\n${escapeHtml(cleanText)}`,
        {
          parseMode: 'HTML',
          disableWebPagePreview: true,
          replyMarkup: closeMarkup,
        }
      )
      bodyForDb = cleanText
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }

  await syncCustomerPromptMessage(admin, api, {
    ticketId: String(ticket.id),
    chatId: targetChatId,
    previousMessageId:
      typeof ticket.last_customer_prompt_message_id === 'number'
        ? ticket.last_customer_prompt_message_id
        : null,
    nextMessageId: sentRes && typeof sentRes.message_id === 'number' ? sentRes.message_id : null,
  })

  const nowIso = new Date().toISOString()
  await admin.from('support_messages').insert({
    ticket_id: ticket.id,
    sender_type: 'agent',
    sender_user_id: params.staffUserId,
    body: bodyForDb,
  })
  await admin
    .from('support_tickets')
    .update({ last_message_at: nowIso })
    .eq('id', ticket.id)
    .eq('assigned_to', params.staffUserId)

  return { ok: true, ticketId: String(ticket.id) }
}

/**
 * Forwards customer GIFs and stickers by Telegram file_id when waiting for or chatting with a live manager.
 */
export async function forwardSupportMediaToHuman(
  admin: SupabaseClient,
  api: TelegramApiClient,
  params: {
    chatId: number
    telegramUserId: number
    telegramUsername: string | null
    userId?: string | null
    media: TelegramSupportMedia
    siteUrl: string
  }
): Promise<{ forwarded: boolean; ticketId?: string; status?: SupportTicketStatus }> {
  const ticket = await getActiveSupportTicketByChat(admin, params.chatId)
  if (!ticket || (ticket.status !== 'waiting_human' && ticket.status !== 'human_active')) {
    return { forwarded: false }
  }

  const bodyForDb = describeMedia(params.media)
  const { data: insertedMsg } = await admin
    .from('support_messages')
    .insert({
      ticket_id: ticket.id,
      telegram_user_id: params.telegramUserId,
      sender_type: 'user',
      sender_user_id: params.userId ?? null,
      body: bodyForDb,
    })
    .select('id')
    .maybeSingle()

  await admin
    .from('support_tickets')
    .update({ last_message_at: new Date().toISOString() })
    .eq('id', ticket.id)

  const chatIds = await resolveSupportStaffChatIds(admin, ticket, 'support_user_message')
  const customerName = await resolveCustomerDisplayName(admin, ticket.user_id)
  const clientLabel = customerName
    ? escapeHtml(customerName)
    : params.telegramUsername
      ? `@${escapeHtml(params.telegramUsername)}`
      : 'Telegram'
  const shortId = escapeHtml(ticket.id.slice(0, 8))
  const replyMarkup = buildAdminSupportKeyboard(
    ticket.id,
    params.siteUrl,
    false,
    ticket.status === 'human_active'
  )

  for (const targetChatId of chatIds) {
    try {
      let sent: { message_id?: number } | void
      if (params.media.kind === 'animation' && api.sendAnimation) {
        const captionText = params.media.caption?.trim().slice(0, 500)
        const caption = [
          `💬 <b>Звернення #${shortId}</b>`,
          `Клієнт: ${clientLabel}`,
          captionText ? escapeHtml(captionText) : '',
        ]
          .filter(Boolean)
          .join('\n')
        sent = await api.sendAnimation(targetChatId, params.media.fileId, {
          caption,
          parseMode: 'HTML',
          replyMarkup,
        })
      } else if (params.media.kind === 'sticker' && api.sendSticker) {
        await api.sendMessage(targetChatId, `💬 <b>Звернення #${shortId}</b> · ${clientLabel}`, {
          parseMode: 'HTML',
        })
        sent = await api.sendSticker(targetChatId, params.media.fileId, { replyMarkup })
      } else {
        sent = await api.sendMessage(
          targetChatId,
          `💬 <b>Звернення #${shortId}</b>\nКлієнт: ${clientLabel}\n${escapeHtml(bodyForDb)}`,
          { parseMode: 'HTML', replyMarkup }
        )
      }

      const msgId = sent && typeof sent.message_id === 'number' ? sent.message_id : null
      if (insertedMsg?.id && msgId !== null) {
        await admin.from('notification_log').upsert(
          {
            channel: 'telegram',
            event_type: 'support_user_message',
            dedupe_key: `support_media:${insertedMsg.id}:${targetChatId}`,
            recipient_chat_id: targetChatId,
            order_id: null,
            payload: {
              ticketId: ticket.id,
              customerName,
              telegramUsername: params.telegramUsername,
              message: bodyForDb,
              status: ticket.status,
            },
            status: 'sent',
            sent_at: new Date().toISOString(),
            telegram_message_id: msgId,
          },
          { onConflict: 'dedupe_key', ignoreDuplicates: true }
        )
      }
    } catch (err) {
      console.error('forwardSupportMediaToHuman send error:', err)
    }
  }

  return { forwarded: true, ticketId: ticket.id, status: ticket.status }
}

export async function handleSupportMessage(params: {
  admin: SupabaseClient
  api: TelegramApiClient
  chatId: number
  telegramUserId: number
  telegramUsername: string | null
  userId?: string | null
  text: string
  siteUrl: string
}): Promise<HandleSupportMessageResult> {
  const rawText = params.text.trim()
  if (rawText.length > MAX_MESSAGE_LENGTH) {
    const ticket = await openOrGetActiveSupportTicket(params.admin, {
      chatId: params.chatId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      userId: params.userId,
      subject: rawText.slice(0, 120),
    })
    return {
      ticketId: ticket.id,
      mode: 'too_long',
      replyText: `Будь ласка, скоротіть питання до ${MAX_MESSAGE_LENGTH} символів — так я відповім швидше й точніше.`,
      needsEscalationButton: true,
    }
  }

  const ticket = await openOrGetActiveSupportTicket(params.admin, {
    chatId: params.chatId,
    telegramUserId: params.telegramUserId,
    telegramUsername: params.telegramUsername,
    userId: params.userId,
    subject: rawText.slice(0, 120),
  })

  // Persist user message first so full history is never lost and each message gets a unique dedupe key
  const { data: insertedUserMsg } = await params.admin
    .from('support_messages')
    .insert({
      ticket_id: ticket.id,
      telegram_user_id: params.telegramUserId,
      sender_type: 'user',
      sender_user_id: params.userId ?? null,
      body: rawText,
    })
    .select('id')
    .maybeSingle()

  const patchSubject = !ticket.subject ? { subject: rawText.slice(0, 120) } : {}
  await params.admin
    .from('support_tickets')
    .update({
      ...patchSubject,
      last_message_at: new Date().toISOString(),
    })
    .eq('id', ticket.id)

  // If ticket is already waiting for or handled by a human manager -> AI stays silent
  if (ticket.status === 'waiting_human' || ticket.status === 'human_active') {
    const dedupeBucket = insertedUserMsg?.id ? String(insertedUserMsg.id) : crypto.randomUUID()
    await enqueueSupportStaffAlert(params.admin, {
      eventType: 'support_user_message',
      ticket,
      message: rawText,
      dedupeBucket,
      api: params.api,
    })

    return {
      ticketId: ticket.id,
      mode: 'forwarded_to_human',
      replyText:
        ticket.status === 'waiting_human'
          ? `Ваше повідомлення додано до звернення. Очікуйте відповідь менеджера (також можете зателефонувати: ${STORE_SUPPORT_PHONE}).`
          : 'Ваше повідомлення передано менеджеру.',
      needsEscalationButton: false,
    }
  }

  // Explicit request for a live manager / complaint / refund -> escalate immediately
  if (looksLikeHumanEscalationRequest(rawText)) {
    await escalateSupportTicket(params.admin, {
      chatId: params.chatId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      userId: params.userId,
      reason: 'Запит клієнта на живого менеджера або рекламація',
      lastUserMessage: rawText,
      api: params.api,
    })
    return {
      ticketId: ticket.id,
      mode: 'escalated',
      replyText: `Зрозумів! Передав ваше звернення менеджеру Zooprofi. Він відповість просто сюди найближчим часом (робочі години: 09:00–20:00, тел. ${STORE_SUPPORT_PHONE}).`,
      needsEscalationButton: false,
    }
  }

  // Block obvious coding, homework, translation, and prompt-injection requests before calling the LLM.
  if (looksLikeOffTopicOrCodingRequest(rawText)) {
    return {
      ticketId: ticket.id,
      mode: 'off_topic',
      replyText:
        'Я допомагаю лише з питаннями про зоомагазин Zooprofi: товари, ціни та наявність, доставка, оплата, графік магазинів і ваші замовлення.',
      needsEscalationButton: false,
    }
  }

  // Kill-switch or missing OPENROUTER_API_KEY -> route gracefully to human support
  const config = isSupportAiEnabled() ? getOpenRouterConfig() : null
  if (!config) {
    await escalateSupportTicket(params.admin, {
      chatId: params.chatId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      userId: params.userId,
      reason: 'AI-помічник тимчасово вимкнений або не налаштований',
      lastUserMessage: rawText,
      api: params.api,
    })
    return {
      ticketId: ticket.id,
      mode: 'escalated',
      replyText: `Зараз передав ваше питання менеджеру Zooprofi — він відповість сюди найближчим часом.\nТелефон підтримки: ${STORE_SUPPORT_PHONE}`,
      needsEscalationButton: false,
    }
  }

  // DB-backed rate limit check
  const allowed = await checkAiRateLimit(
    params.admin,
    params.telegramUserId,
    Boolean(params.userId)
  )
  if (!allowed) {
    return {
      ticketId: ticket.id,
      mode: 'rate_limited',
      replyText: `Ви надіслали багато повідомлень поспіль 🙂 Зачекайте кілька хвилин або натисніть «Покликати оператора», щоб звʼязатися з менеджером (${STORE_SUPPORT_PHONE}).`,
      needsEscalationButton: true,
    }
  }

  // Typing indicator before slow LLM call
  await params.api.sendChatAction?.(params.chatId, 'typing').catch(() => {})

  // Load recent conversation history + grounded live store/catalog/order context
  const [{ data: historyRows }, liveContext] = await Promise.all([
    params.admin
      .from('support_messages')
      .select('sender_type, body')
      .eq('ticket_id', ticket.id)
      .in('sender_type', ['user', 'ai', 'agent'])
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT),
    buildSupportLiveContext({
      admin: params.admin,
      text: rawText,
      userId: params.userId,
      siteUrl: params.siteUrl,
    }),
  ])

  const systemPrompt = buildSupportSystemPrompt(liveContext)
  const historyMessages: OpenRouterChatMessage[] = (historyRows ?? [])
    .slice()
    .reverse()
    .map((m) => ({
      role: m.sender_type === 'user' ? 'user' : 'assistant',
      content: String(m.body).slice(0, 800),
    }))

  const aiOutcome = await callOpenRouterSupport(
    [{ role: 'system', content: systemPrompt }, ...historyMessages],
    config
  )

  if (!aiOutcome.ok) {
    console.error('OpenRouter support error:', aiOutcome.error)
    await escalateSupportTicket(params.admin, {
      chatId: params.chatId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      userId: params.userId,
      reason: 'Тимчасова помилка AI-сервісу',
      lastUserMessage: rawText,
      api: params.api,
    })
    return {
      ticketId: ticket.id,
      mode: 'escalated',
      replyText: `Не вдалося миттєво сформувати авто-відповідь — я вже передав ваше питання менеджеру Zooprofi. Також можете зателефонувати: ${STORE_SUPPORT_PHONE}.`,
      needsEscalationButton: false,
    }
  }

  const aiRes = aiOutcome.result
  await params.admin.from('support_messages').insert({
    ticket_id: ticket.id,
    telegram_user_id: params.telegramUserId,
    sender_type: 'ai',
    body: aiRes.reply,
    model: aiRes.model,
    tokens_in: aiRes.tokensIn,
    tokens_out: aiRes.tokensOut,
  })

  await params.admin
    .from('support_tickets')
    .update({
      ai_turns: (ticket.ai_turns ?? 0) + 1,
      last_message_at: new Date().toISOString(),
    })
    .eq('id', ticket.id)

  if (aiRes.needsHuman) {
    await escalateSupportTicket(params.admin, {
      chatId: params.chatId,
      telegramUserId: params.telegramUserId,
      telegramUsername: params.telegramUsername,
      userId: params.userId,
      reason: aiRes.reason || 'AI визначив потребу в менеджері',
      lastUserMessage: rawText,
      api: params.api,
    })
    return {
      ticketId: ticket.id,
      mode: 'escalated',
      replyText: `${aiRes.reply}\n\nПередав це звернення менеджеру Zooprofi — очікуйте відповідь сюди.`,
      needsEscalationButton: false,
    }
  }

  return {
    ticketId: ticket.id,
    mode: 'ai_replied',
    replyText: aiRes.reply,
    needsEscalationButton: true,
  }
}
