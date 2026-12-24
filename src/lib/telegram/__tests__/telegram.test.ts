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
import { handleTelegramUpdate, type TelegramHandlerDeps, type TelegramTokenRow } from '../handler'

function createMockDeps() {
  const seenUpdates = new Set<number>()
  const tokens = new Map<string, { row: TelegramTokenRow; hash: string; patchHistory: Array<Record<string, unknown>> }>()
  const messages: Array<{ chatId: number; text: string }> = []
  let linkedCount = 0
  let directRegCount = 0

  const deps: TelegramHandlerDeps = {
    siteUrl: 'https://zooprofi.ua',
    api: {
      async sendMessage(chatId, text) {
        messages.push({ chatId, text })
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
  }

  return {
    deps,
    tokens,
    messages,
    getLinkedCount: () => linkedCount,
    getDirectRegCount: () => directRegCount,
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
