export function formatPrice(price: number, currency = 'UAH'): string {
  return new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(price)
}

/**
 * Converts YYYY-MM-DD to end-of-day ISO string in Europe/Kyiv (DST-safe +02:00 / +03:00).
 */
export function kyivEndOfDayFromInput(dateStr: string): string {
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) throw new Error('Некоректний формат дати (РРРР-ММ-ДД)')
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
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
