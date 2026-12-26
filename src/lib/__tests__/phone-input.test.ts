import test from 'node:test'
import assert from 'node:assert/strict'
import { formatPhoneInput } from '../phone-input'
import { normalizePhoneE164 } from '../telegram/phone'

test('formats Ukrainian numbers while typing', () => {
  assert.equal(formatPhoneInput('0501234567'), '+38 050 123 45 67')
  assert.equal(formatPhoneInput('380501234567'), '+38 050 123 45 67')
  assert.equal(formatPhoneInput('+38 (050) 123-45-67'), '+38 050 123 45 67')
  assert.equal(formatPhoneInput('+380501234567'), '+38 050 123 45 67')
  assert.equal(formatPhoneInput('050'), '+38 050')
  assert.equal(formatPhoneInput('380'), '+38 0')
})

test('leaves empty, short and foreign input alone', () => {
  assert.equal(formatPhoneInput(''), '')
  assert.equal(formatPhoneInput('+48 600 123 456'), '+48 600 123 456')
  assert.equal(formatPhoneInput('abc'), 'abc')
  assert.equal(formatPhoneInput('3'), '3')
  assert.equal(formatPhoneInput('38'), '38')
})

test('formatted value normalizes to E.164', () => {
  assert.equal(normalizePhoneE164(formatPhoneInput('0501234567')), '+380501234567')
})
