import test from 'node:test'
import assert from 'node:assert/strict'
import { healthHttpStatus, inspectHealthEnv, isHealthDetailsAuthorized } from '../health'

const validEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  NEXT_PUBLIC_SITE_URL: 'https://zooprofi.pp.ua',
}

test('healthy env is ok with no warnings', () => {
  const report = inspectHealthEnv(validEnv)
  assert.equal(report.ok, true)
  assert.deepEqual(report.missingRequired, [])
  assert.deepEqual(report.warnings, [])
})

test('missing required env fails health', () => {
  const report = inspectHealthEnv({ ...validEnv, SUPABASE_SERVICE_ROLE_KEY: '  ' })
  assert.equal(report.ok, false)
  assert.deepEqual(report.missingRequired, ['SUPABASE_SERVICE_ROLE_KEY'])
})

test('missing site url only warns', () => {
  const report = inspectHealthEnv({ ...validEnv, NEXT_PUBLIC_SITE_URL: undefined })
  assert.equal(report.ok, true)
  assert.ok(report.missingOptional.includes('NEXT_PUBLIC_SITE_URL'))
  assert.ok(report.warnings.some((w) => w.includes('NEXT_PUBLIC_SITE_URL')))
})

test('non-https or malformed site url warns', () => {
  assert.ok(inspectHealthEnv({ ...validEnv, NEXT_PUBLIC_SITE_URL: 'http://zooprofi.pp.ua' }).warnings.length > 0)
  assert.ok(inspectHealthEnv({ ...validEnv, NEXT_PUBLIC_SITE_URL: 'not a url' }).warnings.length > 0)
})

test('half-configured WayForPay warns', () => {
  const report = inspectHealthEnv({ ...validEnv, WAYFORPAY_MERCHANT_ACCOUNT: 'merchant' })
  assert.ok(report.warnings.some((w) => w.startsWith('WayForPay is half-configured')))
  assert.equal(report.ok, true)
})

test('http status is 503 when db or env fails', () => {
  assert.equal(healthHttpStatus(true, true), 200)
  assert.equal(healthHttpStatus(false, true), 503)
  assert.equal(healthHttpStatus(true, false), 503)
})

test('details authorization requires matching bearer secret', () => {
  assert.equal(isHealthDetailsAuthorized('Bearer topsecret', 'topsecret'), true)
  assert.equal(isHealthDetailsAuthorized('Bearer wrong', 'topsecret'), false)
  assert.equal(isHealthDetailsAuthorized(null, 'topsecret'), false)
  assert.equal(isHealthDetailsAuthorized('Bearer ', undefined), false)
})
