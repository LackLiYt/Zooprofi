/**
 * Formats Ukrainian phone numbers while typing: "+38 050 123 45 67".
 * Accepts 0XXXXXXXXX, 380XXXXXXXXX, +38 (0XX) XXX-XX-XX. Leaves non-Ukrainian
 * input untouched so international numbers keep working.
 */
export function formatPhoneInput(value: string): string {
  if (!value) return ''
  if (/[^\d\s()+\-]/.test(value)) return value

  let digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+') && !digits.startsWith('38')) return value

  if (digits.startsWith('380')) {
    digits = digits.slice(2)
  } else if (digits.startsWith('38')) {
    return value
  }
  if (!digits.startsWith('0')) return value

  const local = digits.slice(0, 10)
  const parts = [local.slice(0, 3), local.slice(3, 6), local.slice(6, 8), local.slice(8, 10)]
    .filter(Boolean)
  return `+38 ${parts.join(' ')}`
}
