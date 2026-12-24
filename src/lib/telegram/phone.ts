const E164_RE = /^\+[1-9]\d{7,14}$/
const SYNTHETIC_TG_EMAIL_RE = /^tg_\d+@telegram\.zooprofi\.local$/i
const SYNTHETIC_SMS_EMAIL_RE = /^sms_\d+@phone\.zooprofi\.local$/i

/**
 * Normalizes Ukrainian and international phone numbers to strict E.164 format.
 * Examples:
 * - "050 123 45 67" -> "+380501234567"
 * - "380501234567"  -> "+380501234567"
 * - "+38 (050) 123-45-67" -> "+380501234567"
 * - "+48 600 123 456" -> "+48600123456"
 */
export function normalizePhoneE164(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const hasPlus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return null

  let candidate: string
  if (digits.length === 10 && digits.startsWith('0')) {
    candidate = `+38${digits}`
  } else if (digits.length === 12 && digits.startsWith('380')) {
    candidate = `+${digits}`
  } else if (digits.length === 9 && /^[356789]/.test(digits)) {
    candidate = `+380${digits}`
  } else if (hasPlus) {
    candidate = `+${digits}`
  } else if (digits.length >= 10 && digits.length <= 15) {
    candidate = `+${digits}`
  } else {
    return null
  }

  return E164_RE.test(candidate) ? candidate : null
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return ''
  const norm = normalizePhoneE164(phone)
  if (!norm) return phone
  const ua = norm.match(/^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/)
  if (ua) {
    return `+38 (0${ua[1]}) ${ua[2]}-${ua[3]}-${ua[4]}`
  }
  return norm
}

export function buildSyntheticTelegramEmail(telegramUserId: number): string {
  return `tg_${telegramUserId}@telegram.zooprofi.local`
}

export function isSyntheticTelegramEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return SYNTHETIC_TG_EMAIL_RE.test(email.trim())
}

export function buildSyntheticSmsEmail(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '')
  return `sms_${digits}@phone.zooprofi.local`
}

export function isSyntheticSmsEmail(email: string | null | undefined): boolean {
  if (!email) return false
  return SYNTHETIC_SMS_EMAIL_RE.test(email.trim())
}

export function isSyntheticEmail(email: string | null | undefined): boolean {
  return isSyntheticTelegramEmail(email) || isSyntheticSmsEmail(email)
}
