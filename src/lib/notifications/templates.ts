import { formatPrice } from '../format'
import { paymentLabels, paymentMethodLabels, statusLabels } from '../order-labels'
import { optionalUrlButton, type TelegramReplyMarkup } from '../telegram/api'

export interface OrderNotificationData {
  id: string
  status?: string
  total: number
  currency?: string | null
  payment_status?: string | null
  payment_method?: string | null
  payment_provider?: string | null
  customer_name?: string | null
  customer_phone?: string | null
  customer_email?: string | null
  shipping_address?: Record<string, string> | null
  notes?: string | null
  items?: Array<{ product_name: string; qty: number; unit_price: number }>
}

export interface LowStockItem {
  id: number
  sku: string
  name: string
  stock_qty: number
}

export function escapeHtml(input: string | null | undefined): string {
  if (!input) return ''
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function shortOrderId(orderId: string): string {
  return orderId.slice(0, 8)
}

export function formatDeliveryLine(address: Record<string, string> | null | undefined): string {
  if (!address) return '—'
  if (address.delivery_method === 'pickup') {
    return `Самовивіз: ${escapeHtml(address.store ?? 'магазин Zooprofi')}`
  }
  if (address.delivery_method === 'nova_poshta') {
    const branch = address.np_branch ? `, ${escapeHtml(address.np_branch)}` : ''
    return `Нова Пошта: ${escapeHtml(address.city ?? '')}${branch}`
  }
  const parts = [address.city, address.address, address.post_code]
    .filter(Boolean)
    .map((p) => escapeHtml(p))
  return parts.join(', ') || '—'
}

export function buildOrderCustomerKeyboard(
  orderId: string,
  siteUrl: string,
  canCancel = false
): TelegramReplyMarkup | undefined {
  const cleanUrl = siteUrl.replace(/\/$/, '')
  const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = []
  const openBtn = optionalUrlButton('🔎 Відкрити замовлення', `${cleanUrl}/orders/${orderId}`)
  if (openBtn.length > 0) {
    rows.push(openBtn)
  }
  if (canCancel) {
    rows.push([{ text: '❌ Скасувати замовлення', callback_data: `ord:cancel:${orderId}` }])
  }
  return rows.length > 0 ? { inline_keyboard: rows } : undefined
}

const ADMIN_NEXT_ACTIONS: Record<string, Array<Array<{ status: string; label: string }>>> = {
  pending: [
    [
      { status: 'confirmed', label: '✅ Підтвердити' },
      { status: 'processing', label: '⚙️ В обробку' },
    ],
    [
      { status: 'shipped', label: '🚚 Відправлено' },
      { status: 'cancelled', label: '❌ Скасувати' },
    ],
  ],
  confirmed: [
    [
      { status: 'processing', label: '⚙️ В обробку' },
      { status: 'shipped', label: '🚚 Відправлено' },
    ],
    [{ status: 'cancelled', label: '❌ Скасувати' }],
  ],
  processing: [
    [
      { status: 'shipped', label: '🚚 Відправлено' },
      { status: 'cancelled', label: '❌ Скасувати' },
    ],
  ],
  shipped: [
    [
      { status: 'delivered', label: '📦 Доставлено' },
      { status: 'cancelled', label: '❌ Скасувати' },
    ],
  ],
}

export function canAdminTransitionOrder(fromStatus: string, toStatus: string): boolean {
  const rows = ADMIN_NEXT_ACTIONS[fromStatus] ?? []
  return rows.some((row) => row.some((a) => a.status === toStatus))
}

export function buildAdminOrderKeyboard(
  orderId: string,
  siteUrl: string,
  currentStatus?: string
): TelegramReplyMarkup | undefined {
  const cleanUrl = siteUrl.replace(/\/$/, '')
  const nextRows = ADMIN_NEXT_ACTIONS[currentStatus ?? 'pending'] ?? []
  const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = nextRows.map((row) =>
    row.map((a) => ({
      text: a.label,
      callback_data: `adm:st:${orderId}:${a.status}`,
    }))
  )

  const adminBtn = optionalUrlButton('🔗 Відкрити в адмінці', `${cleanUrl}/admin/orders/${orderId}`)
  if (adminBtn.length > 0) {
    rows.push(adminBtn)
  }
  return rows.length > 0 ? { inline_keyboard: rows } : undefined
}

export function formatOrderCreatedCustomerMessage(order: OrderNotificationData): string {
  const lines = [
    `🛍 <b>Дякуємо за замовлення #${escapeHtml(shortOrderId(order.id))}!</b>`,
    `Статус: <b>${escapeHtml(statusLabels[order.status ?? 'pending'] ?? order.status ?? 'pending')}</b>`,
    `Сума: <b>${escapeHtml(formatPrice(order.total, order.currency ?? 'UAH'))}</b>`,
  ]
  if (order.items && order.items.length > 0) {
    lines.push('', '<b>Товари:</b>')
    for (const item of order.items.slice(0, 8)) {
      lines.push(
        `• ${escapeHtml(item.product_name)} × ${item.qty} — ${escapeHtml(formatPrice(item.unit_price * item.qty, order.currency ?? 'UAH'))}`
      )
    }
    if (order.items.length > 8) {
      lines.push(`• … та ще ${order.items.length - 8} поз.`)
    }
  }
  if (order.shipping_address) {
    lines.push('', `Доставка: ${formatDeliveryLine(order.shipping_address)}`)
  }
  return lines.join('\n')
}

export function formatOrderStatusCustomerMessage(params: {
  orderId: string
  oldStatus?: string | null
  newStatus: string
  total?: number
  currency?: string | null
  note?: string | null
}): string {
  const newLabel = statusLabels[params.newStatus] ?? params.newStatus
  const lines = [
    `🔔 <b>Оновлення замовлення #${escapeHtml(shortOrderId(params.orderId))}</b>`,
    params.oldStatus
      ? `Статус: ${escapeHtml(statusLabels[params.oldStatus] ?? params.oldStatus)} → <b>${escapeHtml(newLabel)}</b>`
      : `Статус: <b>${escapeHtml(newLabel)}</b>`,
  ]
  if (typeof params.total === 'number') {
    lines.push(`Сума: <b>${escapeHtml(formatPrice(params.total, params.currency ?? 'UAH'))}</b>`)
  }
  if (params.note) {
    lines.push(`Коментар: ${escapeHtml(params.note)}`)
  }
  return lines.join('\n')
}

export function formatAdminNewOrderMessage(order: OrderNotificationData): string {
  const lines = [
    `🆕 <b>Нове замовлення #${escapeHtml(shortOrderId(order.id))}</b>`,
    `Сума: <b>${escapeHtml(formatPrice(order.total, order.currency ?? 'UAH'))}</b>`,
    `Клієнт: ${escapeHtml(order.customer_name ?? '—')}`,
    `Телефон: ${escapeHtml(order.customer_phone ?? '—')}`,
  ]
  if (order.payment_method || order.payment_provider) {
    const payStatus = paymentLabels[order.payment_status ?? 'pending'] ?? order.payment_status ?? ''
    const methodLabel =
      (order.payment_method && paymentMethodLabels[order.payment_method]) ??
      order.payment_provider?.toUpperCase() ??
      ''
    lines.push(
      `Оплата: ${escapeHtml(methodLabel)}${payStatus ? ` (${escapeHtml(payStatus)})` : ''}`
    )
  }
  if (order.shipping_address) {
    lines.push(`Доставка: ${formatDeliveryLine(order.shipping_address)}`)
  }
  if (order.items && order.items.length > 0) {
    lines.push('', '<b>Склад:</b>')
    for (const item of order.items.slice(0, 10)) {
      lines.push(`• ${escapeHtml(item.product_name)} × ${item.qty}`)
    }
    if (order.items.length > 10) {
      lines.push(`• … ще ${order.items.length - 10} поз.`)
    }
  }
  if (order.notes) {
    lines.push('', `📝 Примітка: ${escapeHtml(order.notes)}`)
  }
  return lines.join('\n')
}

export function formatAdminOrderCancelledMessage(params: {
  orderId: string
  total?: number
  currency?: string | null
  customerName?: string | null
  customerPhone?: string | null
  reason?: string | null
}): string {
  return [
    `⚠️ <b>Замовлення #${escapeHtml(shortOrderId(params.orderId))} скасовано</b>`,
    params.customerName ? `Клієнт: ${escapeHtml(params.customerName)}` : '',
    params.customerPhone ? `Телефон: ${escapeHtml(params.customerPhone)}` : '',
    typeof params.total === 'number'
      ? `Сума: <b>${escapeHtml(formatPrice(params.total, params.currency ?? 'UAH'))}</b>`
      : '',
    params.reason ? `Причина: ${escapeHtml(params.reason)}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function formatAdminOrderUpdatedMessage(params: {
  orderId: string
  customerName?: string | null
  customerPhone?: string | null
  shippingAddress?: Record<string, string> | null
  notes?: string | null
}): string {
  return [
    `✏️ <b>Клієнт змінив деталі замовлення #${escapeHtml(shortOrderId(params.orderId))}</b>`,
    params.customerName ? `Клієнт: ${escapeHtml(params.customerName)}` : '',
    params.customerPhone ? `Телефон: ${escapeHtml(params.customerPhone)}` : '',
    params.shippingAddress ? `Доставка: ${formatDeliveryLine(params.shippingAddress)}` : '',
    params.notes ? `Примітка: ${escapeHtml(params.notes)}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function formatLowStockMessage(items: LowStockItem[]): string {
  const lines = ['📉 <b>Низький залишок товарів</b>']
  for (const item of items.slice(0, 10)) {
    lines.push(
      `• <b>${escapeHtml(item.name)}</b> (${escapeHtml(item.sku)}) — залишилось <b>${item.stock_qty}</b> шт.`
    )
  }
  return lines.join('\n')
}

export interface PersonalPromoNotificationData {
  promoId: number
  code: string
  discountType: string
  discountValue: number
  minOrderTotal?: number | null
  expiresAt?: string | null
  description?: string | null
}

export function buildPersonalPromoKeyboard(siteUrl: string): TelegramReplyMarkup {
  const cleanUrl = siteUrl.replace(/\/$/, '')
  const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = [
    [{ text: '🎁 Усі мої акції та бонуси', callback_data: 'promo:list' }],
  ]
  const webBtn = optionalUrlButton('🛒 Відкрити на сайті', `${cleanUrl}/account/promotions`)
  if (webBtn.length > 0) {
    rows.push(webBtn)
  }
  return { inline_keyboard: rows }
}

export function formatPersonalPromoMessage(promo: PersonalPromoNotificationData): string {
  const discountLabel =
    promo.discountType === 'percent'
      ? `−${promo.discountValue}%`
      : `−${formatPrice(promo.discountValue)}`

  const lines = [
    '🎁 <b>Новий персональний бонус від Zooprofi!</b>',
    '',
    `Промокод: <code>${escapeHtml(promo.code)}</code>`,
    `Знижка: <b>${escapeHtml(discountLabel)}</b>`,
  ]
  if (promo.minOrderTotal != null && promo.minOrderTotal > 0) {
    lines.push(`Мін. сума замовлення: <b>${escapeHtml(formatPrice(promo.minOrderTotal))}</b>`)
  }
  if (promo.expiresAt) {
    const expStr = new Date(promo.expiresAt).toLocaleDateString('uk-UA', {
      timeZone: 'Europe/Kyiv',
    })
    lines.push(`Діє до: <b>${escapeHtml(expStr)}</b>`)
  }
  if (promo.description) {
    lines.push('', escapeHtml(promo.description))
  }
  lines.push('', 'Натисніть на код, щоб скопіювати, та введіть його у кошику.')
  return lines.join('\n')
}

export interface SupportAlertNotificationData {
  ticketId: string
  customerName?: string | null
  telegramUsername?: string | null
  subject?: string | null
  message: string
  reason?: string | null
}

function formatSupportClientLine(data: SupportAlertNotificationData): string {
  const name = data.customerName?.trim()
  if (name) return `Клієнт: ${escapeHtml(name)}`
  if (data.telegramUsername) return `Клієнт: @${escapeHtml(data.telegramUsername)}`
  return 'Клієнт: Telegram'
}

export function buildAdminSupportKeyboard(
  ticketId: string,
  siteUrl: string,
  closed = false,
  assigned = false
): TelegramReplyMarkup | undefined {
  const cleanUrl = siteUrl.replace(/\/$/, '')
  const rows: NonNullable<TelegramReplyMarkup['inline_keyboard']> = []
  if (!closed) {
    const actions = assigned
      ? [{ text: '✔️ Закрити', callback_data: `sup:adm_close:${ticketId}` }]
      : [
          { text: '✅ Взяти в роботу', callback_data: `sup:take:${ticketId}` },
          { text: '✔️ Закрити', callback_data: `sup:adm_close:${ticketId}` },
        ]
    rows.push(actions)
  }
  const adminBtn = optionalUrlButton(
    '💬 Відкрити в адмінці',
    `${cleanUrl}/admin/support?ticket=${ticketId}`
  )
  if (adminBtn.length > 0) {
    rows.push(adminBtn)
  }
  return rows.length > 0 ? { inline_keyboard: rows } : undefined
}

export function formatAdminSupportEscalationMessage(
  data: SupportAlertNotificationData
): string {
  const shortId = data.ticketId.slice(0, 8)
  const lines = [
    `🆘 <b>Звернення в підтримку #${escapeHtml(shortId)}</b>`,
    formatSupportClientLine(data),
  ]
  if (data.reason) {
    lines.push(`Причина: ${escapeHtml(data.reason)}`)
  }
  lines.push('', `<b>Повідомлення:</b>\n${escapeHtml(data.message)}`)
  return lines.join('\n')
}

export function formatAdminSupportUserMessage(
  data: SupportAlertNotificationData
): string {
  const shortId = data.ticketId.slice(0, 8)
  const lines = [
    `💬 <b>Нове повідомлення у зверненні #${escapeHtml(shortId)}</b>`,
    formatSupportClientLine(data),
    '',
    escapeHtml(data.message),
  ]
  return lines.join('\n')
}

export function parseAdminChatIds(raw: string | undefined | null): number[] {
  if (!raw) return []
  const ids = new Set<number>()
  for (const part of raw.split(',')) {
    const num = Number(part.trim())
    if (Number.isInteger(num) && num !== 0) {
      ids.add(num)
    }
  }
  return Array.from(ids)
}
