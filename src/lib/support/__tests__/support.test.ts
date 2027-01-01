import test from 'node:test'
import assert from 'node:assert/strict'
import {
  callOpenRouterSupport,
  isSupportAiEnabled,
  parseSupportModelOutput,
  sanitizeAiReplyText,
} from '../openrouter'
import {
  extractProductSearchQuery,
  looksLikeHumanEscalationRequest,
  looksLikeOrderQuery,
  looksLikePhoneEntry,
  looksLikeProductQuery,
} from '../context'
import { buildSupportSystemPrompt } from '../knowledge'
import {
  handleTelegramUpdate,
  type LinkedProfileRow,
  type TelegramHandlerDeps,
  type TelegramTokenRow,
} from '../../telegram/handler'

test('parses valid JSON output, fenced JSON, and plain text fallback from OpenRouter', () => {
  const json = parseSupportModelOutput(
    '{"reply":"Магазин працює **09:00–20:00** <b>щодня</b>","needs_human":false,"reason":""}'
  )
  assert.equal(json.reply, 'Магазин працює 09:00–20:00 щодня')
  assert.equal(json.needsHuman, false)

  const fenced = parseSupportModelOutput(
    '```json\n{"reply":"Передаю менеджеру","needs_human":true,"reason":"повернення коштів"}\n```'
  )
  assert.equal(fenced.reply, 'Передаю менеджеру')
  assert.equal(fenced.needsHuman, true)
  assert.equal(fenced.reason, 'повернення коштів')

  const plain = parseSupportModelOutput('Вітаємо! Доставка від 1500 грн безкоштовна.')
  assert.equal(plain.reply, 'Вітаємо! Доставка від 1500 грн безкоштовна.')
  assert.equal(plain.needsHuman, false)

  assert.equal(sanitizeAiReplyText('<script>alert(1)</script>Привіт **друже**'), 'alert(1)Привіт друже')
})

test('detects product, order, escalation, and phone intents accurately', () => {
  assert.equal(looksLikeProductQuery('Чи є корм Royal Canin 15 кг і яка ціна?'), true)
  assert.equal(looksLikeProductQuery('Який графік роботи?'), false)
  assert.equal(
    extractProductSearchQuery('Підкажіть, будь ласка, чи є корм Royal Canin Maxi 15кг?'),
    'корм royal canin maxi 15кг'
  )

  assert.equal(looksLikeOrderQuery('Який статус мого замовлення #a1b2c3d4?'), true)
  assert.equal(looksLikeOrderQuery('Де моя ТТН?'), true)
  assert.equal(looksLikeOrderQuery('Де ваш магазин у Львові?'), false)

  assert.equal(looksLikeHumanEscalationRequest('Покличте живого оператора'), true)
  assert.equal(looksLikeHumanEscalationRequest('Хочу повернення коштів за брак'), true)
  assert.equal(looksLikeHumanEscalationRequest('Які години роботи в неділю?'), false)

  assert.equal(looksLikePhoneEntry('+380501234567'), true)
  assert.equal(looksLikePhoneEntry('050 123 45 67'), true)
  assert.equal(looksLikePhoneEntry('Чи є знижки на Whiskas?'), false)
})

test('system prompt includes live store facts, free shipping threshold, and strict guardrails without PII', () => {
  const prompt = buildSupportSystemPrompt({
    siteUrl: 'https://zooprofi.ua',
    stores: [
      {
        name: 'Zooprofi Сихів',
        city: 'Львів',
        address: 'пр. Червоної Калини, 62',
        phone: '+380507202232',
        hours: '09:00–20:00',
        rating: 4.6,
        reviewCount: 73,
      },
    ],
    products: [
      {
        name: 'Royal Canin Maxi Adult 15kg',
        price: 2450,
        compareAtPrice: 2799,
        currency: 'UAH',
        inStock: true,
        stockQty: 5,
        url: 'https://zooprofi.ua/products/rc-maxi',
      },
    ],
    orders: [
      {
        shortId: 'f67f773b',
        statusLabel: 'Підтверджено',
        total: 420,
        currency: 'UAH',
        deliveryMethod: 'самовивіз з магазину',
        trackingNumber: null,
        carrier: null,
        createdDate: '24.12.2026',
      },
    ],
  })

  assert.match(prompt, /1\s?500/)
  assert.match(prompt, /Zooprofi Сихів/)
  assert.match(prompt, /Royal Canin Maxi Adult 15kg/)
  assert.match(prompt, /#f67f773b/)
  assert.match(prompt, /needs_human/)
})

test('callOpenRouterSupport disables reasoning, retries without it on HTTP 400, and falls back on 429', async () => {
  const calls: Array<{ model: string; hasReasoning: boolean }> = []
  const outcome = await callOpenRouterSupport(
    [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'Графік?' },
    ],
    {
      apiKey: 'test-key',
      model: 'primary:free',
      fallbackModel: 'fallback:cheap',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as {
          model: string
          reasoning?: { enabled?: boolean }
        }
        calls.push({ model: body.model, hasReasoning: body.reasoning?.enabled === false })
        if (body.model === 'primary:free' && body.reasoning) {
          return new Response('reasoning parameter unsupported', { status: 400 })
        }
        if (body.model === 'primary:free') {
          return new Response('rate limited', { status: 429 })
        }
        return new Response(
          JSON.stringify({
            model: 'fallback:cheap',
            choices: [
              {
                message: {
                  content: '{"reply":"Працюємо з 09:00 до 20:00","needs_human":false,"reason":""}',
                },
              },
            ],
            usage: { prompt_tokens: 120, completion_tokens: 15 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      },
    }
  )

  assert.deepEqual(calls, [
    { model: 'primary:free', hasReasoning: true },
    { model: 'primary:free', hasReasoning: false },
    { model: 'fallback:cheap', hasReasoning: true },
  ])
  assert.equal(outcome.ok, true)
  if (outcome.ok) {
    assert.equal(outcome.result.model, 'fallback:cheap')
    assert.equal(outcome.result.tokensIn, 120)
    assert.equal(outcome.result.tokensOut, 15)
    assert.equal(outcome.result.reply, 'Працюємо з 09:00 до 20:00')
  }

  const prevFlag = process.env.SUPPORT_AI_ENABLED
  const prevKey = process.env.OPENROUTER_API_KEY
  process.env.OPENROUTER_API_KEY = 'abc'
  process.env.SUPPORT_AI_ENABLED = 'false'
  assert.equal(isSupportAiEnabled(), false)
  process.env.SUPPORT_AI_ENABLED = 'true'
  assert.equal(isSupportAiEnabled(), true)
  if (prevFlag === undefined) delete process.env.SUPPORT_AI_ENABLED
  else process.env.SUPPORT_AI_ENABLED = prevFlag
  if (prevKey === undefined) delete process.env.OPENROUTER_API_KEY
  else process.env.OPENROUTER_API_KEY = prevKey
})

test('handler protects awaiting_contact verification and restricts sup:take to staff', async () => {
  const seen = new Set<number>()
  const messages: Array<{ chatId: number; text: string }> = []
  const answers: Array<{ id: string; text?: string; showAlert?: boolean }> = []
  const edited: Array<{ chatId: number; messageId: number; text: string }> = []
  let supportCalls = 0
  let staffTakeCalls = 0

  const awaitingToken: TelegramTokenRow = {
    id: 'tok-1',
    purpose: 'verify_phone',
    user_id: 'u-1',
    status: 'awaiting_contact',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    telegram_user_id: 1001,
  }

  const profiles = new Map<number, LinkedProfileRow>([
    [
      2002,
      {
        id: 'u-cust',
        role: 'customer',
        full_name: 'Клієнт',
        phone: '+380501112233',
        telegram_notifications_enabled: true,
        telegram_promo_opt_in: true,
        telegram_staff_alerts: false,
      },
    ],
    [
      3003,
      {
        id: 'u-mgr',
        role: 'manager',
        full_name: 'Ольга',
        phone: '+380509998877',
        telegram_notifications_enabled: true,
        telegram_promo_opt_in: true,
        telegram_staff_alerts: true,
      },
    ],
  ])

  const deps: TelegramHandlerDeps = {
    siteUrl: 'https://zooprofi.ua',
    api: {
      async sendMessage(chatId, text) {
        messages.push({ chatId, text })
      },
      async answerCallbackQuery(id, text, showAlert) {
        answers.push({ id, text, showAlert })
      },
      async editMessageText(chatId, messageId, text) {
        edited.push({ chatId, messageId, text })
      },
    },
    async claimUpdateId(id) {
      if (seen.has(id)) return false
      seen.add(id)
      return true
    },
    async findActiveTokenByHash() {
      return null
    },
    async findAwaitingTokenByTelegramUser(tgId) {
      return tgId === 1001 ? awaitingToken : null
    },
    async updateToken() {},
    async linkVerifiedPhoneToUser() {
      return { ok: true }
    },
    async registerDirectFromTelegram() {
      return { ok: true, created: true }
    },
    async findProfileByTelegramUser(tgId) {
      return profiles.get(tgId) ?? null
    },
    async handleSupportMessage() {
      supportCalls += 1
      return {
        ticketId: 't-1',
        mode: 'ai_replied',
        replyText: '<b>Відповідь</b> з <safe> AI',
        needsEscalationButton: true,
      }
    },
    async updateSupportTicketAsStaff({ action }) {
      staffTakeCalls += 1
      if (staffTakeCalls > 1) {
        return {
          ok: false,
          error: 'Звернення вже взяв інший менеджер.',
          status: 'human_active',
          subject: 'Питання',
          assigned: true,
        }
      }
      return { ok: true, status: action === 'take' ? 'human_active' : 'closed', subject: 'Питання' }
    },
  }

  // 1) User with awaiting_contact MUST NOT reach AI support
  const r1 = await handleTelegramUpdate(
    { update_id: 1, message: { message_id: 1, from: { id: 1001 }, chat: { id: 1001 }, text: '+380501234567' } },
    deps
  )
  assert.equal(r1.reason, 'plain_text_prompted')
  assert.equal(supportCalls, 0)

  // 2) Linked user text routes to AI support and escapes HTML
  const r2 = await handleTelegramUpdate(
    { update_id: 2, message: { message_id: 2, from: { id: 2002 }, chat: { id: 2002 }, text: 'Який графік?' } },
    deps
  )
  assert.equal(r2.reason, 'support_ai_replied')
  assert.equal(supportCalls, 1)
  assert.match(messages[messages.length - 1].text, /&lt;b&gt;Відповідь&lt;\/b&gt;/)

  // 3) Customer cannot click admin sup:take button
  const r3 = await handleTelegramUpdate(
    {
      update_id: 3,
      callback_query: {
        id: 'cq-cust',
        from: { id: 2002 },
        message: { message_id: 50, chat: { id: 2002 } },
        data: 'sup:take:00000000-0000-0000-0000-000000000001',
      },
    },
    deps
  )
  assert.equal(r3.reason, 'support_admin_forbidden')
  assert.equal(staffTakeCalls, 0)
  assert.equal(answers[answers.length - 1].showAlert, true)

  // 4) Manager CAN click admin sup:take button
  const r4 = await handleTelegramUpdate(
    {
      update_id: 4,
      callback_query: {
        id: 'cq-mgr',
        from: { id: 3003 },
        message: { message_id: 51, chat: { id: 3003 } },
        data: 'sup:take:00000000-0000-0000-0000-000000000001',
      },
    },
    deps
  )
  assert.equal(r4.reason, 'support_taken')
  assert.equal(staffTakeCalls, 1)
  assert.match(edited[edited.length - 1].text, /Взято в роботу/)

  // 5) Second manager clicking sup:take on stale card gets alert + refreshed markup without sup:take
  const r5 = await handleTelegramUpdate(
    {
      update_id: 5,
      callback_query: {
        id: 'cq-mgr-2',
        from: { id: 3003 },
        message: { message_id: 52, chat: { id: 3003 } },
        data: 'sup:take:00000000-0000-0000-0000-000000000001',
      },
    },
    deps
  )
  assert.equal(r5.reason, 'support_admin_failed')
  assert.equal(answers[answers.length - 1].showAlert, true)
  assert.match(edited[edited.length - 1].text, /Вже в роботі/)
})
