// Simple in-memory rate limiter (per-instance).
// For multi-instance production deployments, replace with Upstash Redis or Supabase RPC.

interface Entry {
  count: number
  resetAt: number
}

const store = new Map<string, Entry>()

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const entry = store.get(key)

  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (entry.count >= limit) {
    return false
  }

  entry.count++
  return true
}

/**
 * Extracts a client IP preferring trusted single-value proxy headers (`x-real-ip`, `cf-connecting-ip`)
 * and falling back to the rightmost `x-forwarded-for` entry to reduce spoofing when proxies append.
 */
export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  const xff = request.headers.get('x-forwarded-for')
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length > 0) {
      return parts[parts.length - 1]
    }
  }

  return 'unknown'
}

// Cleanup stale entries every 5 minutes without preventing Node process shutdown
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key)
  }
}, 300_000)

if (typeof cleanupTimer === 'object' && typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref()
}
