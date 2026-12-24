import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSyntheticTelegramEmail,
  formatPhoneDisplay,
  isSyntheticTelegramEmail,
  normalizePhoneE164,
} from '../phone'
import {
  buildTelegramDeepLink,
  generateAuthToken,
  hashAuthToken,
  sanitizeNextPath,
  timingSafeEqualString,
} from '../tokens'
import { sanitizeRedirectPath } from '../../security/redirect'
import { sanitizePostgrestSearch } from '../../queries/products'
import {
  handleTelegramUpdate,
  type BotOrderSummary,
  type LinkedProfileRow,
  type TelegramHandlerDeps,
  type TelegramTokenRow,
} from '../handler'

function createMockDeps() {
  const seenUpdates = new Set<number>()
  const tokens = new Map<string, { row: TelegramTokenRow; hash: string; patchHistory: Array<Record<string, unknown>> }>()
  const messages: Array<{ chatId: number; text: string }> = []
  const callbackAnswers: Array<{ id: string; text?: string; showAlert?: boolean }> = []
  const editedMessages: Array<{ chatId: number; messageId: number; text: string }> = []
  const profiles = new Map<number, LinkedProfileRow>()
  const orders = new Map<string, BotOrderSummary>()
  let linkedCount = 0
  let directRegCount = 0
  let staffStatusChanges = 0

  const deps: TelegramHandlerDeps = {
    siteUrl: 'https://zooprofi.ua',
    api: {
      async sendMessage(chatId, text) {
        messages.push({ chatId, text })
      },
      async answerCallbackQuery(id, text, showAlert) {
        callbackAnswers.push({ id, text, showAlert })
      },
      async editMessageText(chatId, messageId, text) {
        editedMessages.push({ chatId, messageId, text })
      },
    },
    async claimUpdateId(id) {
      if (seenUpdates.has(id)) return false
      seenUpdates.add(id)
      return true
    },
    async findActiveTokenByHash(hash) {
      for (const entry of tokens.values()) {
        if (entry.hash === hash && ['pending', 'awaiting_contact'].includes(entry.row.status)) {
          return entry.row
        }
      }
      return null
    },
    async findAwaitingTokenByTelegramUser(tgId) {
      for (const entry of tokens.values()) {
        if (entry.row.telegram_user_id === tgId && entry.row.status === 'awaiting_contact') {
          return entry.row
        }
      }
      return null
    },
    async updateToken(id, patch) {
      const entry = tokens.get(id)
      if (!entry) return
      entry.patchHistory.push(patch)
      entry.row = { ...entry.row, ...patch } as TelegramTokenRow
    },
    async linkVerifiedPhoneToUser() {
      linkedCount += 1
      return { ok: true }
    },
    async registerDirectFromTelegram() {
      directRegCount += 1
      return { ok: true, created: true }
    },
    async findProfileByTelegramUser(tgId) {
      return profiles.get(tgId) ?? null
    },
    async listUserOrders(userId) {
      return Array.from(orders.values()).filter((o) => o.user_id === userId)
    },
    async getOrderById(orderId) {
      return orders.get(orderId) ?? null
    },
    async findUserOrderByShortId(userId, shortId) {
      const clean = shortId.replace(/^#/, '').toLowerCase()
      return (
        Array.from(orders.values()).find(
          (o) => o.user_id === userId && o.id.toLowerCase().startsWith(clean)
        ) ?? null
      )
    },
    async cancelOrderAsUser({ orderId, userId }) {
      const order = orders.get(orderId)
      if (!order || order.user_id !== userId) return { ok: false, error: 'Замовлення не знайдено.' }
      if (order.status !== 'pending') return { ok: false, error: 'Не можна скасувати.' }
      order.status = 'cancelled'
      return { ok: true, order }
    },
    async updateOrderStatusAsStaff({ orderId, newStatus }) {
      const order = orders.get(orderId)
      if (!order) return { ok: false, error: 'Not found' }
      const oldStatus = order.status ?? 'pending'
      order.status = newStatus
      staffStatusChanges += 1
      return { ok: true, oldStatus, order }
    },
    async toggleNotificationPref({ userId, field }) {
      for (const p of profiles.values()) {
        if (p.id === userId) {
          p[field] = !p[field]
          return { ...p }
        }
      }
      return null
    },
  }

  return {
    deps,
    tokens,
    messages,
    callbackAnswers,
    editedMessages,
    profiles,
    orders,
    getLinkedCount: () => linkedCount,
    getDirectRegCount: () => directRegCount,
    getStaffStatusChanges: () => staffStatusChanges,
  }
}

test('normalizes Ukrainian and international phone numbers to E.164', () => {
  assert.equal(normalizePhoneE164('050 123 45 67'), '+380501234567')
  assert.equal(normalizePhoneE164('380501234567'), '+380501234567')
  assert.equal(normalizePhoneE164('+38 (050) 123-45-67'), '+380501234567')
  assert.equal(normalizePhoneE164('+48 600 123 456'), '+48600123456')
  assert.equal(normalizePhoneE164('abc'), null)
  assert.equal(normalizePhoneE164('12345'), null)
  assert.equal(formatPhoneDisplay('+380501234567'), '+38 (050) 123-45-67')
})

test('handles synthetic Telegram email detection', () => {
  const email = buildSyntheticTelegramEmail(123456789)
  assert.equal(isSyntheticTelegramEmail(email), true)
  assert.equal(isSyntheticTelegramEmail('user@gmail.com'), false)
})

test('generates safe Telegram tokens and prevents open redirects', () => {
  const { raw, hash } = generateAuthToken()
  assert.ok(raw.length <= 64)
  assert.equal(hashAuthToken(raw), hash)
  assert.ok(buildTelegramDeepLink('@ZooprofiBot', raw).startsWith('https://t.me/ZooprofiBot?start='))
  assert.equal(timingSafeEqualString('secret123', 'secret123'), true)
  assert.equal(timingSafeEqualString('secret123', 'secret124'), false)
  assert.equal(sanitizeNextPath('/account'), '/account')
  assert.equal(sanitizeNextPath('//evil.com'), '/')
  assert.equal(sanitizeNextPath('https://evil.com'), '/')
  assert.equal(sanitizeRedirectPath('/account/orders?page=2#top'), '/account/orders?page=2#top')
  assert.equal(sanitizeRedirectPath('javascript:alert(1)', '/account'), '/account')
  assert.equal(sanitizeRedirectPath('//evil.com', '/account'), '/account')
  assert.equal(sanitizeRedirectPath('/\\evil.com', '/account'), '/account')
  assert.equal(sanitizeRedirectPath('/ok\r\nSet-Cookie: a=1', '/'), '/')
  assert.equal(sanitizePostgrestSearch('корм, (2кг)%_*\\'), 'корм 2кг \\%\\_')
})

test('rejects spoofed forwarded contacts and plain-text phone numbers', async () => {
  const mock = createMockDeps()
  const spoofed = await handleTelegramUpdate(
    {
      update_id: 1,
      message: {
        message_id: 10,
        from: { id: 100, username: 'attacker' },
        chat: { id: 100 },
        contact: { phone_number: '+380501112233', user_id: 999 },
      },
    },
    mock.deps
  )
  assert.equal(spoofed.reason, 'spoofed_contact_rejected')
  assert.equal(mock.getDirectRegCount(), 0)

  const plainText = await handleTelegramUpdate(
    {
      update_id: 2,
      message: {
        message_id: 11,
        from: { id: 100 },
        chat: { id: 100 },
        text: '+380501112233',
      },
    },
    mock.deps
  )
  assert.equal(plainText.reason, 'plain_text_prompted')
  assert.equal(mock.getDirectRegCount(), 0)
})

test('deduplicates retried webhook update_id', async () => {
  const mock = createMockDeps()
  const update = {
    update_id: 42,
    message: {
      message_id: 1,
      from: { id: 500 },
      chat: { id: 500 },
      text: '/start',
    },
  }
  const r1 = await handleTelegramUpdate(update, mock.deps)
  const r2 = await handleTelegramUpdate(update, mock.deps)
  assert.equal(r1.reason, 'direct_start')
  assert.equal(r2.reason, 'duplicate_update')
})

test('completes verify_phone flow end-to-end and direct bot registration', async () => {
  const mock = createMockDeps()
  const { raw, hash } = generateAuthToken()
  mock.tokens.set('tok-1', {
    hash,
    patchHistory: [],
    row: {
      id: 'tok-1',
      purpose: 'verify_phone',
      user_id: 'user-uuid-1',
      status: 'pending',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      telegram_user_id: null,
    },
  })

  const startRes = await handleTelegramUpdate(
    {
      update_id: 100,
      message: {
        message_id: 1,
        from: { id: 777, username: 'petlover' },
        chat: { id: 777 },
        text: `/start ${raw}`,
      },
    },
    mock.deps
  )
  assert.equal(startRes.reason, 'awaiting_contact')

  const contactRes = await handleTelegramUpdate(
    {
      update_id: 101,
      message: {
        message_id: 2,
        from: { id: 777, username: 'petlover' },
        chat: { id: 777 },
        contact: { phone_number: '0501234567', user_id: 777 },
      },
    },
    mock.deps
  )
  assert.equal(contactRes.reason, 'phone_verified')
  assert.equal(mock.getLinkedCount(), 1)
  assert.equal(mock.tokens.get('tok-1')?.row.status, 'completed')

  // Direct registration without token
  const directRes = await handleTelegramUpdate(
    {
      update_id: 102,
      message: {
        message_id: 3,
        from: { id: 888, first_name: 'Оля' },
        chat: { id: 888 },
        contact: { phone_number: '+380671234567', user_id: 888 },
      },
    },
    mock.deps
  )
  assert.equal(directRes.reason, 'direct_registered')
  assert.equal(mock.getDirectRegCount(), 1)
})

test('handles /orders, customer cancel ownership check, and /notifications toggle', async () => {
  const mock = createMockDeps()
  const orderId = '11111111-2222-3333-4444-555555555555'
  mock.profiles.set(1001, {
    id: 'user-a',
    role: 'customer',
    full_name: 'Оксана',
    phone: '+380501112233',
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: true,
    telegram_staff_alerts: false,
  })
  mock.profiles.set(1002, {
    id: 'user-b',
    role: 'customer',
    full_name: 'Петро',
    phone: '+380509998877',
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: false,
    telegram_staff_alerts: false,
  })
  mock.orders.set(orderId, {
    id: orderId,
    user_id: 'user-a',
    status: 'pending',
    total: 750,
    currency: 'UAH',
    created_at: new Date().toISOString(),
  })

  const listRes = await handleTelegramUpdate(
    {
      update_id: 200,
      message: { message_id: 1, from: { id: 1001 }, chat: { id: 1001 }, text: '/orders' },
    },
    mock.deps
  )
  assert.equal(listRes.reason, 'orders_listed')

  // User B must NOT be able to view or cancel User A's order
  const forbiddenView = await handleTelegramUpdate(
    {
      update_id: 201,
      callback_query: {
        id: 'cq-1',
        from: { id: 1002 },
        message: { message_id: 5, chat: { id: 1002 } },
        data: `ord:view:${orderId}`,
      },
    },
    mock.deps
  )
  assert.equal(forbiddenView.reason, 'order_forbidden')

  // User A confirms cancellation
  const cancelRes = await handleTelegramUpdate(
    {
      update_id: 202,
      callback_query: {
        id: 'cq-2',
        from: { id: 1001 },
        message: { message_id: 6, chat: { id: 1001 } },
        data: `ord:cancel_ok:${orderId}`,
      },
    },
    mock.deps
  )
  assert.equal(cancelRes.reason, 'order_cancelled_by_customer')
  assert.equal(mock.orders.get(orderId)?.status, 'cancelled')

  // Notification toggle (enabled by default -> opt out)
  const toggleRes = await handleTelegramUpdate(
    {
      update_id: 203,
      callback_query: {
        id: 'cq-3',
        from: { id: 1001 },
        message: { message_id: 7, chat: { id: 1001 } },
        data: 'notif:toggle:promo',
      },
    },
    mock.deps
  )
  assert.equal(toggleRes.reason, 'notif_toggled')
  assert.equal(mock.profiles.get(1001)?.telegram_promo_opt_in, false)
})

test('blocks non-staff from admin inline status buttons and allows staff', async () => {
  const mock = createMockDeps()
  const orderId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
  mock.orders.set(orderId, {
    id: orderId,
    user_id: 'user-a',
    status: 'pending',
    total: 900,
    currency: 'UAH',
    created_at: new Date().toISOString(),
  })
  mock.profiles.set(2001, {
    id: 'cust-1',
    role: 'customer',
    full_name: 'Гість',
    phone: null,
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: false,
    telegram_staff_alerts: false,
  })
  mock.profiles.set(2002, {
    id: 'mgr-1',
    role: 'manager',
    full_name: 'Марія',
    phone: null,
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: false,
    telegram_staff_alerts: true,
  })

  const denied = await handleTelegramUpdate(
    {
      update_id: 300,
      callback_query: {
        id: 'cq-adm-1',
        from: { id: 2001 },
        message: { message_id: 10, chat: { id: -1001 } },
        data: `adm:st:${orderId}:confirmed`,
      },
    },
    mock.deps
  )
  assert.equal(denied.reason, 'admin_status_forbidden')
  assert.equal(mock.getStaffStatusChanges(), 0)

  const allowed = await handleTelegramUpdate(
    {
      update_id: 301,
      callback_query: {
        id: 'cq-adm-2',
        from: { id: 2002 },
        message: { message_id: 10, chat: { id: -1001 } },
        data: `adm:st:${orderId}:confirmed`,
      },
    },
    mock.deps
  )
  assert.equal(allowed.reason, 'admin_status_updated')
  assert.equal(mock.getStaffStatusChanges(), 1)
  assert.equal(mock.orders.get(orderId)?.status, 'confirmed')
})

test('still calls answerCallbackQuery when editMessageText fails', async () => {
  const mock = createMockDeps()
  const orderId = '99999999-8888-7777-6666-555555555555'
  mock.orders.set(orderId, {
    id: orderId,
    user_id: 'user-a',
    status: 'pending',
    total: 350,
    currency: 'UAH',
    created_at: new Date().toISOString(),
  })
  mock.profiles.set(3001, {
    id: 'adm-1',
    role: 'admin',
    full_name: 'Адмін',
    phone: null,
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: false,
    telegram_staff_alerts: true,
  })
  mock.deps.api.editMessageText = async () => {
    throw new Error('Bad Request: message is not modified')
  }

  const res = await handleTelegramUpdate(
    {
      update_id: 400,
      callback_query: {
        id: 'cq-fail-edit',
        from: { id: 3001 },
        message: { message_id: 20, chat: { id: 3001 } },
        data: `adm:st:${orderId}:processing`,
      },
    },
    mock.deps
  )

  assert.equal(res.reason, 'admin_status_updated')
  assert.equal(mock.orders.get(orderId)?.status, 'processing')
  assert.equal(mock.callbackAnswers.length, 1)
  assert.equal(mock.callbackAnswers[0]?.id, 'cq-fail-edit')
})

test('handles /promos, promo:list callback, and personal_promo_enabled toggle', async () => {
  const mock = createMockDeps()
  mock.profiles.set(4001, {
    id: 'vip-user',
    role: 'customer',
    full_name: 'Аліна',
    phone: '+380501234567',
    pet_tier: 'VIP',
    progress: 80,
    telegram_notifications_enabled: true,
    telegram_promo_opt_in: true,
    telegram_staff_alerts: false,
    personal_promo_enabled: true,
    promo_tags: ['vip'],
  })
  mock.deps.listUserPersonalPromos = async (profile) =>
    profile.personal_promo_enabled === false
      ? []
      : [
          {
            id: 1,
            code: 'VIP15',
            discount_type: 'percent',
            discount_value: 15,
            min_order_total: 500,
            expires_at: null,
            description: 'Бонус для VIP',
          },
        ]
  mock.deps.listPetSaleHighlights = async () => [
    {
      name: 'Farmina Cat',
      slug: 'farmina-cat',
      price: 400,
      compare_at_price: 500,
      currency: 'UAH',
    },
  ]
  mock.deps.countUserStats = async () => ({ ordersCount: 4, petsCount: 1 })

  // Unlinked user
  const unlinked = await handleTelegramUpdate(
    {
      update_id: 500,
      message: { message_id: 1, from: { id: 9999 }, chat: { id: 9999 }, text: '/promos' },
    },
    mock.deps
  )
  assert.equal(unlinked.reason, 'promos_unlinked')

  // Linked user sees code and pet sale highlight
  const listed = await handleTelegramUpdate(
    {
      update_id: 501,
      message: { message_id: 2, from: { id: 4001 }, chat: { id: 4001 }, text: '🎁 Мої акції' },
    },
    mock.deps
  )
  assert.equal(listed.reason, 'promos_listed')
  const lastMsg = mock.messages[mock.messages.length - 1]?.text ?? ''
  assert.match(lastMsg, /<code>VIP15<\/code>/)
  assert.match(lastMsg, /Farmina Cat/)

  // Toggle personal_promo_enabled off via callback
  const toggled = await handleTelegramUpdate(
    {
      update_id: 502,
      callback_query: {
        id: 'cq-personal',
        from: { id: 4001 },
        message: { message_id: 3, chat: { id: 4001 } },
        data: 'notif:toggle:personal',
      },
    },
    mock.deps
  )
  assert.equal(toggled.reason, 'notif_toggled')
  assert.equal(mock.profiles.get(4001)?.personal_promo_enabled, false)

  // Refresh via promo:list callback shows disabled message
  const refreshed = await handleTelegramUpdate(
    {
      update_id: 503,
      callback_query: {
        id: 'cq-promo-list',
        from: { id: 4001 },
        message: { message_id: 4, chat: { id: 4001 } },
        data: 'promo:list',
      },
    },
    mock.deps
  )
  assert.equal(refreshed.reason, 'promos_listed')
  const lastEdit = mock.editedMessages[mock.editedMessages.length - 1]?.text ?? ''
  assert.match(lastEdit, /вимкнені/)
})
