import crypto from 'node:crypto'

export const TELEGRAM_TOKEN_TTL_MS = 10 * 60 * 1000 // 10 minutes

export function generateAuthToken(): { raw: string; hash: string } {
  // 24 bytes base64url = 32 chars (Telegram start parameter limit is 64 chars)
  const raw = crypto.randomBytes(24).toString('base64url')
  return { raw, hash: hashAuthToken(raw) }
}

export function hashAuthToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return '/'
  const trimmed = next.trim()
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed
  }
  return '/'
}

export function buildTelegramDeepLink(botUsername: string, rawToken: string): string {
  const cleanUser = botUsername.replace(/^@/, '').trim()
  return `https://t.me/${cleanUser}?start=${encodeURIComponent(rawToken)}`
}
