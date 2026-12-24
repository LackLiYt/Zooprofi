import crypto from 'node:crypto'

export const SMS_OTP_TTL_MS = 5 * 60 * 1000 // 5 minutes
export const SMS_RESEND_COOLDOWN_SEC = 60
export const SMS_MAX_ATTEMPTS = 5
export const SMS_MAX_PER_PHONE_PER_HOUR = 5
export const SMS_MAX_PER_IP_PER_HOUR = 15

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000))
}

function getOtpSecret(): string {
  const explicit = process.env.SMS_OTP_SECRET?.trim()
  if (explicit) return explicit
  const fallback = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (fallback) {
    return crypto.createHash('sha256').update(`zooprofi-sms-otp:${fallback}`).digest('hex')
  }
  return 'dev-only-sms-otp-secret'
}

export function hashOtpCode(phoneE164: string, code: string, secret?: string): string {
  return crypto
    .createHmac('sha256', secret ?? getOtpSecret())
    .update(`${phoneE164}:${code}`)
    .digest('hex')
}

export function hashClientIp(ip: string): string {
  return crypto.createHash('sha256').update(`zooprofi-ip:${ip.trim()}`).digest('hex')
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) {
    return false
  }
  const bufA = Buffer.from(a, 'hex')
  const bufB = Buffer.from(b, 'hex')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function buildSmsOtpMessage(code: string): string {
  return `Zooprofi: ваш код підтвердження — ${code}. Дійсний 5 хв.`
}
