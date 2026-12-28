#!/usr/bin/env node
// Read-only health/API smoke checks for a deployed Zooprofi site.
// Usage: node scripts/check-api.mjs [baseUrl] [--json]
// Never mutates data: only GET requests and POSTs with invalid/incomplete payloads that must be rejected.
import process from 'node:process'

const args = process.argv.slice(2)
const asJson = args.includes('--json')
const baseUrl = (
  args.find((a) => !a.startsWith('--')) ||
  process.env.CHECK_BASE_URL ||
  'https://zooprofi.pp.ua'
).replace(/\/+$/, '')

async function call(method, path, { json, raw, headers } = {}) {
  const started = performance.now()
  try {
    const res = await fetch(baseUrl + path, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'user-agent': 'zooprofi-check-api/1',
        ...(json !== undefined || raw !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: raw !== undefined ? raw : json !== undefined ? JSON.stringify(json) : undefined,
    })
    const text = await res.text()
    let body = null
    try {
      body = JSON.parse(text)
    } catch {}
    return { status: res.status, headers: res.headers, text, body, ms: Math.round(performance.now() - started) }
  } catch (err) {
    return { error: err?.cause?.code || err?.name || String(err), ms: Math.round(performance.now() - started) }
  }
}

const checks = []
async function check(name, fn) {
  try {
    const result = await fn()
    checks.push({ name, ok: Boolean(result.ok), detail: result.detail })
  } catch (err) {
    checks.push({ name, ok: false, detail: `threw: ${err?.message || err}` })
  }
}

const securityHeaders = [
  'x-content-type-options',
  'referrer-policy',
  'strict-transport-security',
  'permissions-policy',
]

await check('home page loads with security headers', async () => {
  const r = await call('GET', '/')
  if (r.error) return { ok: false, detail: r.error }
  const missing = securityHeaders.filter((h) => !r.headers.get(h))
  return {
    ok: r.status === 200 && missing.length === 0 && (r.headers.get('content-type') || '').includes('text/html'),
    detail: `status=${r.status} ${r.ms}ms${missing.length ? ` missing=[${missing.join(',')}]` : ''}`,
  }
})

await check('HTML is not framed on /checkout', async () => {
  const r = await call('GET', '/checkout')
  if (r.error) return { ok: false, detail: r.error }
  const xfo = r.headers.get('x-frame-options') || r.headers.get('content-security-policy') || ''
  return { ok: [200, 302, 307].includes(r.status) && /deny|frame-ancestors/i.test(xfo), detail: `status=${r.status} x-frame-options=${r.headers.get('x-frame-options') ?? 'none'}` }
})

await check('robots.txt disallows /api/', async () => {
  const r = await call('GET', '/robots.txt')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && /Disallow:\s*\/api\//.test(r.text), detail: `status=${r.status}` }
})

await check('sitemap.xml responds', async () => {
  const r = await call('GET', '/sitemap.xml')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && /<urlset/.test(r.text), detail: `status=${r.status} ${r.ms}ms` }
})

await check('GET /api/health is ok', async () => {
  const r = await call('GET', '/api/health')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && r.body?.status === 'ok', detail: `status=${r.status} body=${r.text.slice(0, 120)}` }
})

await check('GET /api/search/suggest returns items', async () => {
  const r = await call('GET', '/api/search/suggest?q=%D0%BA%D0%BE%D1%80%D0%BC')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && Array.isArray(r.body?.items), detail: `status=${r.status} items=${r.body?.items?.length} ${r.ms}ms` }
})

await check('GET /api/wishlist-products returns products', async () => {
  const r = await call('GET', '/api/wishlist-products?ids=1')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && Array.isArray(r.body?.products), detail: `status=${r.status} products=${r.body?.products?.length}` }
})

await check('POST /api/cart/validate validates items', async () => {
  const r = await call('POST', '/api/cart/validate', { json: { items: [{ productId: 1, qty: 1 }] } })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && Array.isArray(r.body?.items), detail: `status=${r.status} items=${r.body?.items?.length}` }
})

await check('POST /api/cart/validate rejects invalid JSON', async () => {
  const r = await call('POST', '/api/cart/validate', { raw: '{bad' })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 400, detail: `status=${r.status}` }
})

await check('POST /api/promos/validate rejects empty body', async () => {
  const r = await call('POST', '/api/promos/validate', { json: {} })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 400, detail: `status=${r.status}` }
})

await check('GET /api/addresses requires auth', async () => {
  const r = await call('GET', '/api/addresses')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 401, detail: `status=${r.status}` }
})

await check('POST /api/orders rejects empty body', async () => {
  const r = await call('POST', '/api/orders', { json: {} })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 400, detail: `status=${r.status}` }
})

await check('GET /api/sync/cart works without auth', async () => {
  const r = await call('GET', '/api/sync/cart')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 200 && r.body?.authenticated === false, detail: `status=${r.status} authenticated=${r.body?.authenticated}` }
})

await check('GET /api/cron/notifications requires CRON_SECRET', async () => {
  const r = await call('GET', '/api/cron/notifications')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 401, detail: `status=${r.status}` }
})

await check('POST /api/admin/imports/parse requires staff auth', async () => {
  const r = await call('POST', '/api/admin/imports/parse', { json: {} })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 401, detail: `status=${r.status}` }
})

await check('WayForPay webhook rejects unsigned payload', async () => {
  const r = await call('POST', '/api/payments/wayforpay/webhook', { json: {} })
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 401, detail: `status=${r.status}` }
})

await check('WayForPay webhook only accepts POST', async () => {
  const r = await call('GET', '/api/payments/wayforpay/webhook')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 405, detail: `status=${r.status}` }
})

await check('unknown API route returns JSON 404', async () => {
  const r = await call('GET', '/api/__does_not_exist__')
  if (r.error) return { ok: false, detail: r.error }
  return { ok: r.status === 404, detail: `status=${r.status}` }
})

const failed = checks.filter((c) => !c.ok)
if (asJson) {
  console.log(JSON.stringify({ baseUrl, ok: failed.length === 0, checks }, null, 2))
} else {
  console.log(`API checks for ${baseUrl}`)
  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name} — ${c.detail}`)
  console.log(`\n${checks.length - failed.length}/${checks.length} passed`)
}
process.exitCode = failed.length === 0 ? 0 : 1
