import test from 'node:test'
import assert from 'node:assert/strict'
import { isPublicTelegramButtonUrl } from '../../telegram/api'
import {
  buildWayForPayAck,
  signWayForPayFields,
  verifyWayForPayWebhookSignature,
} from '../../payment/wayforpay'
import { syncAdminOrderCards, syncAdminSupportCards } from '../dispatcher'
import {
  buildAdminOrderKeyboard,
  buildAdminSupportKeyboard,
  buildOrderCustomerKeyboard,
  buildPersonalPromoKeyboard,
  canAdminTransitionOrder,
  escapeHtml,
  formatAdminNewOrderMessage,
  formatAdminOrderUpdatedMessage,
  formatAdminSupportEscalationMessage,
  formatAdminSupportUserMessage,
  formatLowStockMessage,
  formatOrderCreatedCustomerMessage,
  formatOrderStatusCustomerMessage,
  formatPersonalPromoMessage,
  parseAdminChatIds,
} from '../templates'

test('escapes HTML special characters in user-supplied text', () => {
  assert.equal(escapeHtml('<script>alert("x")</script> & Co'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co')
  assert.equal(escapeHtml(null), '')
})

test('parses single and comma-separated TELEGRAM_ADMIN_CHAT_ID values', () => {
  assert.deepEqual(parseAdminChatIds('-1001234567890, 42, bad, 0, 42'), [-1001234567890, 42])
  assert.deepEqual(parseAdminChatIds(''), [])
  assert.deepEqual(parseAdminChatIds(undefined), [])
})

test('formats customer order created and status changed messages safely', () => {
  const created = formatOrderCreatedCustomerMessage({
    id: '12345678-aaaa-bbbb-cccc-1234567890ab',
    status: 'pending',
    total: 1250,
    currency: 'UAH',
    items: [{ product_name: 'Корм <Royal> & Co', qty: 2, unit_price: 625 }],
    shipping_address: { delivery_method: 'nova_poshta', city: 'Львів', np_branch: '№12' },
  })
  assert.match(created, /#12345678/)
  assert.match(created, /Корм &lt;Royal&gt; &amp; Co/)
  assert.match(created, /Нова Пошта: Львів, №12/)

  const statusMsg = formatOrderStatusCustomerMessage({
    orderId: '12345678-aaaa-bbbb-cccc-1234567890ab',
    oldStatus: 'pending',
    newStatus: 'confirmed',
    note: 'Готуємо до відправки',
  })
  assert.match(statusMsg, /Очікує підтвердження → <b>Підтверджено<\/b>/)
  assert.match(statusMsg, /Готуємо до відправки/)
})

test('formats admin notifications and builds safe keyboards', () => {
  const adminMsg = formatAdminNewOrderMessage({
    id: 'abcdef12-0000-0000-0000-000000000000',
    status: 'pending',
    total: 500,
    currency: 'UAH',
    customer_name: 'Іван <Тест>',
    customer_phone: '+380501234567',
    payment_method: 'cod',
    payment_status: 'pending',
    items: [{ product_name: 'Мʼячик', qty: 1, unit_price: 500 }],
  })
  assert.match(adminMsg, /Оплата при отриманні/)
  assert.match(adminMsg, /Іван &lt;Тест&gt;/)
  assert.match(adminMsg, /#abcdef12/)

  const lowStock = formatLowStockMessage([
    { id: 1, sku: 'SKU-1', name: 'Farmina <Mini>', stock_qty: 2 },
  ])
  assert.match(lowStock, /Farmina &lt;Mini&gt;/)
  assert.match(lowStock, /<b>2<\/b>/)

  const custKb = buildOrderCustomerKeyboard('ord-1', 'https://zooprofi.ua/', true)
  assert.equal(custKb?.inline_keyboard?.[0]?.[0]?.url, 'https://zooprofi.ua/orders/ord-1')
  assert.equal(custKb?.inline_keyboard?.[1]?.[0]?.callback_data, 'ord:cancel:ord-1')

  const admKb = buildAdminOrderKeyboard('ord-1', 'https://zooprofi.ua/', 'pending')
  assert.equal(admKb?.inline_keyboard?.[0]?.[0]?.callback_data, 'adm:st:ord-1:confirmed')
})

test('omits non-public localhost URL buttons while preserving callback buttons', () => {
  assert.equal(isPublicTelegramButtonUrl('https://zooprofi.ua/orders/1'), true)
  assert.equal(isPublicTelegramButtonUrl('http://localhost:3000/orders/1'), false)
  assert.equal(isPublicTelegramButtonUrl('http://127.0.0.1:3000/orders/1'), false)
  assert.equal(isPublicTelegramButtonUrl('http://myhost.local/orders/1'), false)
  assert.equal(isPublicTelegramButtonUrl('javascript:alert(1)'), false)

  const custLocal = buildOrderCustomerKeyboard('ord-1', 'http://localhost:3000', true)
  assert.equal(custLocal?.inline_keyboard?.length, 1)
  assert.equal(custLocal?.inline_keyboard?.[0]?.[0]?.callback_data, 'ord:cancel:ord-1')

  const custLocalNoCancel = buildOrderCustomerKeyboard('ord-1', 'http://localhost:3000', false)
  assert.equal(custLocalNoCancel, undefined)

  const admLocal = buildAdminOrderKeyboard('ord-1', 'http://localhost:3000', 'pending')
  const allButtons = (admLocal?.inline_keyboard ?? []).flat()
  assert.ok(allButtons.length > 0)
  assert.ok(allButtons.every((b) => !b.url && Boolean(b.callback_data)))
})

test('formats admin order updated message with edited shipping details', () => {
  const msg = formatAdminOrderUpdatedMessage({
    orderId: 'abcdef12-0000-0000-0000-000000000000',
    customerName: 'Нове Імʼя <Test>',
    customerPhone: '+380671112233',
    shippingAddress: { city: 'Львів', address: 'вул. Городоцька, 10', post_code: '79000' },
    notes: 'Передзвонити',
  })
  assert.match(msg, /Нове Імʼя &lt;Test&gt;/)
  assert.match(msg, /\+380671112233/)
  assert.match(msg, /Доставка: Львів, вул\. Городоцька, 10, 79000/)
  assert.match(msg, /Передзвонити/)
})

test('formats personal promo notification safely and guards localhost URL', () => {
  const msg = formatPersonalPromoMessage({
    promoId: 7,
    code: 'VIP15',
    discountType: 'percent',
    discountValue: 15,
    minOrderTotal: 500,
    expiresAt: '2026-12-31T21:59:59.000Z',
    description: 'Спеціальний бонус <VIP> & Co',
  })
  assert.match(msg, /<code>VIP15<\/code>/)
  assert.match(msg, /−15%/)
  assert.match(msg, /500/)
  assert.match(msg, /&lt;VIP&gt; &amp; Co/)

  const fixedMsg = formatPersonalPromoMessage({
    promoId: 8,
    code: 'GIFT100',
    discountType: 'fixed',
    discountValue: 100,
  })
  assert.match(fixedMsg, /<code>GIFT100<\/code>/)
  assert.match(fixedMsg, /−100/)

  const localKb = buildPersonalPromoKeyboard('http://localhost:3000')
  assert.equal(localKb.inline_keyboard?.length, 1)
  assert.equal(localKb.inline_keyboard?.[0]?.[0]?.callback_data, 'promo:list')

  const prodKb = buildPersonalPromoKeyboard('https://zooprofi.ua/')
  assert.equal(prodKb.inline_keyboard?.length, 2)
  assert.equal(
    prodKb.inline_keyboard?.[1]?.[0]?.url,
    'https://zooprofi.ua/account/promotions'
  )
})

test('admin Telegram keyboard only offers forward status transitions', () => {
  const callbacksFor = (status: string) =>
    (buildAdminOrderKeyboard('ord-1', 'https://zooprofi.ua', status)?.inline_keyboard ?? [])
      .flat()
      .map((b) => b.callback_data)
      .filter((d): d is string => Boolean(d))

  assert.deepEqual(callbacksFor('pending'), [
    'adm:st:ord-1:confirmed',
    'adm:st:ord-1:processing',
    'adm:st:ord-1:shipped',
    'adm:st:ord-1:cancelled',
  ])
  assert.deepEqual(callbacksFor('confirmed'), [
    'adm:st:ord-1:processing',
    'adm:st:ord-1:shipped',
    'adm:st:ord-1:cancelled',
  ])
  assert.deepEqual(callbacksFor('processing'), [
    'adm:st:ord-1:shipped',
    'adm:st:ord-1:cancelled',
  ])
  assert.deepEqual(callbacksFor('shipped'), [
    'adm:st:ord-1:delivered',
    'adm:st:ord-1:cancelled',
  ])
  assert.deepEqual(callbacksFor('delivered'), [])
  assert.deepEqual(callbacksFor('cancelled'), [])
  assert.deepEqual(callbacksFor('refunded'), [])

  assert.equal(canAdminTransitionOrder('pending', 'confirmed'), true)
  assert.equal(canAdminTransitionOrder('processing', 'confirmed'), false)
  assert.equal(canAdminTransitionOrder('shipped', 'delivered'), true)
  assert.equal(canAdminTransitionOrder('delivered', 'cancelled'), false)

  const takenKb = buildAdminSupportKeyboard('t-1', 'https://zooprofi.ua', false, true)
  const takenCallbacks = (takenKb?.inline_keyboard ?? []).flat().map((b) => b.callback_data)
  assert.ok(!takenCallbacks.includes('sup:take:t-1'))
  assert.ok(takenCallbacks.includes('sup:adm_close:t-1'))
})

test('signs and verifies WayForPay webhook HMAC-MD5 signatures and ACK payload', () => {
  const secret = 'test-merchant-secret'
  const fields = ['test_merch', 'ord-123', 450, 'UAH', '123456', '41****1111', 'Approved', 1100]
  const sig = signWayForPayFields(fields, secret)

  assert.equal(
    verifyWayForPayWebhookSignature(
      {
        merchantAccount: 'test_merch',
        orderReference: 'ord-123',
        amount: 450,
        currency: 'UAH',
        authCode: '123456',
        cardPan: '41****1111',
        transactionStatus: 'Approved',
        reasonCode: 1100,
        merchantSignature: sig,
      },
      secret
    ),
    true
  )
  assert.equal(
    verifyWayForPayWebhookSignature(
      {
        merchantAccount: 'test_merch',
        orderReference: 'ord-123',
        amount: 450,
        currency: 'UAH',
        authCode: '123456',
        cardPan: '41****1111',
        transactionStatus: 'Approved',
        reasonCode: 1100,
        merchantSignature: '0'.repeat(32),
      },
      secret
    ),
    false
  )

  const ack = buildWayForPayAck('ord-123', secret, 1700000000)
  assert.equal(ack.status, 'accept')
  assert.equal(ack.signature, signWayForPayFields(['ord-123', 'accept', 1700000000], secret))
})

test('syncAdminOrderCards updates all other admins with forward-only buttons', async () => {
  const edited: Array<{
    chatId: number
    messageId: number
    text: string
    callbacks: string[]
  }> = []

  const mockAdmin = {
    from() {
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        not: async () => ({
          data: [
            { recipient_chat_id: 111, telegram_message_id: 10 },
            { recipient_chat_id: 222, telegram_message_id: 20 },
            { recipient_chat_id: 333, telegram_message_id: 30 },
          ],
          error: null,
        }),
      }
      return chain
    },
  } as unknown as Parameters<typeof syncAdminOrderCards>[0]

  const count = await syncAdminOrderCards(mockAdmin, {
    orderId: '6adcdc0e-0000-0000-0000-000000000000',
    order: {
      id: '6adcdc0e-0000-0000-0000-000000000000',
      status: 'confirmed',
      total: 2190,
      currency: 'UAH',
    },
    actorLabel: 'Володя · Telegram',
    excludeChatId: 111,
    excludeMessageId: 10,
    api: {
      async sendMessage() {},
      async editMessageText(chatId, messageId, text, options) {
        edited.push({
          chatId,
          messageId,
          text,
          callbacks: (options?.replyMarkup?.inline_keyboard ?? [])
            .flat()
            .map((b) => b.callback_data)
            .filter((d): d is string => Boolean(d)),
        })
      },
    },
  })

  assert.equal(count, 2)
  assert.deepEqual(
    edited.map((e) => [e.chatId, e.messageId]),
    [
      [222, 20],
      [333, 30],
    ]
  )
  for (const item of edited) {
    assert.match(item.text, /Підтверджено/)
    assert.match(item.text, /Володя · Telegram/)
    assert.ok(!item.callbacks.includes('adm:st:6adcdc0e-0000-0000-0000-000000000000:confirmed'))
    assert.ok(item.callbacks.includes('adm:st:6adcdc0e-0000-0000-0000-000000000000:processing'))
  }
})

test('support alert messages prefer site profile full name over Telegram username', () => {
  const esc = formatAdminSupportEscalationMessage({
    ticketId: 'f6b8b41f-0000-0000-0000-000000000000',
    customerName: 'Бовтач Володимир <Тест>',
    telegramUsername: 'gl0f1x',
    message: 'Питання',
  })
  assert.match(esc, /Клієнт: Бовтач Володимир &lt;Тест&gt;/)
  assert.doesNotMatch(esc, /@gl0f1x/)

  const fallback = formatAdminSupportUserMessage({
    ticketId: 'f6b8b41f-0000-0000-0000-000000000000',
    telegramUsername: 'gl0f1x',
    message: 'Привіт',
  })
  assert.match(fallback, /Клієнт: @gl0f1x/)
})

test('syncAdminSupportCards hides Take on assigned tickets and hides both buttons on close', async () => {
  const edited: Array<{ chatId: number; messageId: number; callbacks: string[] }> = []
  const mockAdmin = {
    from() {
      const chain: Record<string, unknown> = {
        select: () => chain,
        in: () => chain,
        not: () => chain,
        eq: (col: string) =>
          col === 'payload->>ticketId'
            ? Promise.resolve({
                data: [
                  { recipient_chat_id: 111, telegram_message_id: 10 },
                  { recipient_chat_id: 222, telegram_message_id: 20 },
                ],
                error: null,
              })
            : chain,
      }
      return chain
    },
  } as unknown as Parameters<typeof syncAdminSupportCards>[0]

  const api = {
    async sendMessage() {},
    async editMessageText(
      chatId: number,
      messageId: number,
      _text: string,
      options?: { replyMarkup?: { inline_keyboard?: Array<Array<{ callback_data?: string }>> } }
    ) {
      edited.push({
        chatId,
        messageId,
        callbacks: (options?.replyMarkup?.inline_keyboard ?? [])
          .flat()
          .map((b) => b.callback_data)
          .filter((d): d is string => Boolean(d)),
      })
    },
  }

  const takenCount = await syncAdminSupportCards(mockAdmin, {
    ticketId: 't-1',
    closed: false,
    assigned: true,
    stateLabel: 'Взято в роботу',
    excludeChatId: 111,
    excludeMessageId: 10,
    api,
  })
  assert.equal(takenCount, 1)
  assert.deepEqual(edited[0], {
    chatId: 222,
    messageId: 20,
    callbacks: ['sup:adm_close:t-1'],
  })

  edited.length = 0
  const closedCount = await syncAdminSupportCards(mockAdmin, {
    ticketId: 't-1',
    closed: true,
    assigned: true,
    stateLabel: 'Закрито',
    api,
  })
  assert.equal(closedCount, 2)
  assert.deepEqual(edited[0].callbacks, [])
  assert.deepEqual(edited[1].callbacks, [])
})
