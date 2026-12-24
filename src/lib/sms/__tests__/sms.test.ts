import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSmsOtpMessage,
  generateOtpCode,
  hashClientIp,
  hashOtpCode,
  timingSafeEqualHex,
} from '../otp'
import { parseSmsClubResponse, parseTurboSmsResponse, resolveSmsProviderName } from '../providers'
import {
  buildSyntheticSmsEmail,
  isSyntheticEmail,
  isSyntheticSmsEmail,
} from '../../telegram/phone'

test('generates 6-digit OTP and hashes with HMAC safely', () => {
  const code = generateOtpCode()
  assert.match(code, /^\d{6}$/)

  const h1 = hashOtpCode('+380501234567', code, 'secret-a')
  const h2 = hashOtpCode('+380501234567', code, 'secret-a')
  const hOtherPhone = hashOtpCode('+380671234567', code, 'secret-a')
  const hOtherSecret = hashOtpCode('+380501234567', code, 'secret-b')

  assert.equal(h1, h2)
  assert.notEqual(h1, code)
  assert.notEqual(h1, hOtherPhone)
  assert.notEqual(h1, hOtherSecret)
  assert.equal(timingSafeEqualHex(h1, h2), true)
  assert.equal(timingSafeEqualHex(h1, hOtherPhone), false)
  assert.equal(timingSafeEqualHex('not-hex', h1), false)
  assert.match(buildSmsOtpMessage(code), new RegExp(code))
})

test('hashes client IP without exposing raw address', () => {
  const ipHash = hashClientIp('192.168.1.10')
  assert.ok(!ipHash.includes('192.168'))
  assert.equal(ipHash.length, 64)
})

test('handles synthetic SMS email detection alongside Telegram emails', () => {
  const smsEmail = buildSyntheticSmsEmail('+380501234567')
  assert.equal(smsEmail, 'sms_380501234567@phone.zooprofi.local')
  assert.equal(isSyntheticSmsEmail(smsEmail), true)
  assert.equal(isSyntheticEmail(smsEmail), true)
  assert.equal(isSyntheticEmail('tg_12345@telegram.zooprofi.local'), true)
  assert.equal(isSyntheticEmail('client@example.com'), false)
})

test('guards against mock SMS fallback in production', () => {
  assert.equal(resolveSmsProviderName(undefined, 'development'), 'mock')
  assert.equal(resolveSmsProviderName('mock', 'development'), 'mock')
  assert.equal(resolveSmsProviderName('turbosms', 'production'), 'turbosms')
  assert.throws(() => resolveSmsProviderName(undefined, 'production'))
  assert.throws(() => resolveSmsProviderName('mock', 'production'))
  assert.throws(() => resolveSmsProviderName('unknown_gw', 'development'))
})

test('validates TurboSMS response codes including per-recipient rejections', () => {
  const ok = parseTurboSmsResponse(
    JSON.stringify({
      response_code: 801,
      response_result: [{ message_id: 'msg-1', response_code: 0 }],
    })
  )
  assert.equal(ok.messageId, 'msg-1')
  assert.throws(() => parseTurboSmsResponse(JSON.stringify({ response_status: 'ERR' })))
  assert.throws(() =>
    parseTurboSmsResponse(
      JSON.stringify({
        response_code: 801,
        response_result: [{ response_code: 406, response_status: 'NOT_ALLOWED_RECIPIENT' }],
      })
    )
  )
  assert.throws(() => parseTurboSmsResponse('<html>502</html>'))
})

test('validates SMSClub HTTP 200 responses and rejects error payloads', () => {
  const ok = parseSmsClubResponse(
    JSON.stringify({ success_request: { info: { '1049281': '380501234567' } } })
  )
  assert.equal(ok.messageId, '1049281')

  assert.throws(() =>
    parseSmsClubResponse(
      JSON.stringify({ success_request: { add_info: { '380501234567': 'Invalid src_addr' } } })
    )
  )
  assert.throws(() => parseSmsClubResponse(JSON.stringify({ error: 'Unauthorized' })))
})
