export function formatPrice(price: number, currency = 'UAH'): string {
  if (currency === 'UAH') {
    const num = new Intl.NumberFormat('uk-UA', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(price)
    return `${num} ₴`
  }
  return new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(price)
}

/**
 * Ukrainian pluralization helper: ukPlural(n, ['товар', 'товари', 'товарів']).
 */
export function ukPlural(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(Math.trunc(n))
  const mod10 = abs % 10
  const mod100 = abs % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
  return forms[2]
}

export function formatKyivDate(iso: string): string {
  return new Date(iso).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' })
}

export function formatKyivDateTime(iso: string): string {
  return new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' })
}

/**
 * Converts YYYY-MM-DD to end-of-day ISO string in Europe/Kyiv (DST-safe +02:00 / +03:00).
 * Validates real calendar dates (rejects e.g. 2027-02-31).
 */
export function kyivEndOfDayFromInput(dateStr: string): string {
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) throw new Error('Некоректний формат дати (РРРР-ММ-ДД)')
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  if (
    noonUtc.getUTCFullYear() !== year ||
    noonUtc.getUTCMonth() !== month - 1 ||
    noonUtc.getUTCDate() !== day
  ) {
    throw new Error('Неіснуюча календарна дата')
  }
  const tzName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Kyiv',
    timeZoneName: 'shortOffset',
  })
    .formatToParts(noonUtc)
    .find((p) => p.type === 'timeZoneName')?.value
  const offsetMatch = tzName?.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/)
  const offsetHours = offsetMatch ? Number(offsetMatch[1]) : 2
  const offsetMins = offsetMatch && offsetMatch[2] ? Number(offsetMatch[2]) : 0
  const sign = offsetHours < 0 ? '-' : '+'
  const absH = String(Math.abs(offsetHours)).padStart(2, '0')
  const absM = String(Math.abs(offsetMins)).padStart(2, '0')
  return new Date(`${m[1]}-${m[2]}-${m[3]}T23:59:59${sign}${absH}:${absM}`).toISOString()
}
