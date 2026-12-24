import ExcelJS from 'exceljs'
import type {
  EndCondition,
  ImportWarning,
  ParsedPromoRule,
  ParsedPromotionsResult,
} from './types'
import {
  cleanSpaces,
  extractBarcodeSuffix,
  extractCellText,
  extractTextWarnings,
  normalizeHexColor,
  parseExclusionClause,
} from './normalize'

interface ParsedBlockHeader {
  discountPercent: number
  endCondition: EndCondition
  endsAt: string | null
  blockTitle: string
  warnings: ImportWarning[]
}

function getKyivNowParts(now: Date): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const [y, m, d] = fmt.format(now).split('-').map(Number)
  return { year: y, month: m, day: d }
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

/**
 * Computes end-of-day ISO timestamp in Europe/Kyiv (+02:00/+03:00 safely handled via offset).
 */
export function kyivEndOfDayIso(year: number, month: number, day: number): string {
  // Approximate UTC via noon anchor, then resolve Kyiv offset via Intl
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
  const absM = String(offsetMins).padStart(2, '0')
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return new Date(`${year}-${mm}-${dd}T23:59:59${sign}${absH}:${absM}`).toISOString()
}

export function parsePromoBlockHeader(
  raw: string,
  options: { now?: Date; defaultYear?: number } = {}
): ParsedBlockHeader | null {
  const text = cleanSpaces(raw)
  if (!text) return null

  // Match lines starting with a discount percent like "15% до 10.03", "40% до закінчкння залишків", "10% на постійній основі"
  const pctMatch = text.match(/^(?:-\s*)?(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*(.*)$/)
  if (!pctMatch) return null

  const discountPercent = Number(pctMatch[1].replace(',', '.'))
  if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent > 95) {
    return null
  }

  const tail = cleanSpaces(pctMatch[2])
  const warnings: ImportWarning[] = extractTextWarnings(text)
  const now = options.now ?? new Date()
  const kyivToday = getKyivNowParts(now)

  let endCondition: EndCondition = 'permanent'
  let endsAt: string | null = null
  let blockTitle = `Акція -${discountPercent}%`

  if (/до\s+закінч[еик]нн[яю]|до\s+остатк|поки\s+є\s+в\s+наявн|залишк/i.test(tail)) {
    endCondition = 'while_in_stock'
    blockTitle = `Акція -${discountPercent}% (до закінчення залишків)`
    if (/закінчкнн/i.test(tail) && !warnings.some((w) => w.code === 'typo_detected')) {
      warnings.push({
        code: 'typo_detected',
        message: 'Розпізнано умову «до закінчення залишків» (опечатка в заголовку)',
        severity: 'info',
      })
    }
  } else if (/постійн|безстроков|на\s+постоянн/i.test(tail)) {
    endCondition = 'permanent'
    blockTitle = `Акція -${discountPercent}% (постійна)`
  } else {
    const fullDateMatch = tail.match(/до\s+(\d{1,2})[./](\d{1,2})[./](\d{2,4})/i)
    const shortDateMatch = !fullDateMatch ? tail.match(/до\s+(\d{1,2})[./](\d{1,2})\b/i) : null

    if (fullDateMatch) {
      const day = Number(fullDateMatch[1])
      const month = Number(fullDateMatch[2])
      const yearRaw = Number(fullDateMatch[3])
      const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw
      if (!isValidCalendarDate(year, month, day)) {
        endCondition = 'date'
        endsAt = null
        blockTitle = `Акція -${discountPercent}% (${tail})`
        warnings.push({
          code: 'expired_date',
          message: `Некоректна календарна дата: ${fullDateMatch[1]}.${fullDateMatch[2]}.${year}`,
          severity: 'blocking',
        })
      } else {
        endCondition = 'date'
        endsAt = kyivEndOfDayIso(year, month, day)
        blockTitle = `Акція -${discountPercent}% до ${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`
        if (new Date(endsAt).getTime() <= now.getTime()) {
          warnings.push({
            code: 'expired_date',
            message: `Дата закінчення (${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}) вже минула`,
            severity: 'blocking',
          })
        }
      }
    } else if (shortDateMatch) {
      const day = Number(shortDateMatch[1])
      const month = Number(shortDateMatch[2])
      let year = options.defaultYear ?? kyivToday.year
      if (!isValidCalendarDate(year, month, day)) {
        endCondition = 'date'
        endsAt = null
        blockTitle = `Акція -${discountPercent}% (${tail})`
        warnings.push({
          code: 'expired_date',
          message: `Некоректна календарна дата: ${shortDateMatch[1]}.${shortDateMatch[2]}`,
          severity: 'blocking',
        })
      } else {
        if (!options.defaultYear) {
          const candidate = kyivEndOfDayIso(year, month, day)
          if (new Date(candidate).getTime() < now.getTime()) {
            year += 1
          }
        }
        if (!isValidCalendarDate(year, month, day)) {
          endCondition = 'date'
          endsAt = null
          blockTitle = `Акція -${discountPercent}% (${tail})`
          warnings.push({
            code: 'expired_date',
            message: `Некоректна календарна дата для ${year} року: ${shortDateMatch[1]}.${shortDateMatch[2]}.${year}`,
            severity: 'blocking',
          })
        } else {
          endCondition = 'date'
          endsAt = kyivEndOfDayIso(year, month, day)
          blockTitle = `Акція -${discountPercent}% до ${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`
          warnings.push({
            code: 'missing_year',
            message: `Рік не вказано («до ${shortDateMatch[1]}.${shortDateMatch[2]}») — запропоновано ${year}, підтвердьте дату`,
            severity: 'blocking',
          })
        }
      }
    } else if (tail) {
      blockTitle = `Акція -${discountPercent}% (${tail})`
    }
  }

  return {
    discountPercent,
    endCondition,
    endsAt,
    blockTitle,
    warnings,
  }
}

function isIgnoredTitleLine(text: string): boolean {
  const lower = text.toLowerCase()
  return lower === 'акції' || lower === 'акции' || lower === 'promotions'
}

function guessBrandHint(includeText: string): string | null {
  const first = cleanSpaces(includeText).split(/\s+/)[0]
  if (!first) return null
  return first.replace(/[.,;:!?()]/g, '')
}

function parsePromoLines(
  entries: Array<{ rowIndex: number; rawText: string; isHeaderHint?: boolean }>,
  kind: 'promotions' | 'text_paste',
  options: { now?: Date; defaultYear?: number } = {}
): ParsedPromotionsResult {
  const rows: ParsedPromoRule[] = []
  const fileWarnings: ImportWarning[] = []
  let currentBlock: ParsedBlockHeader | null = null
  let blockIndex = 0

  for (const entry of entries) {
    const raw = entry.rawText
    const cleaned = cleanSpaces(raw)
    if (!cleaned || isIgnoredTitleLine(cleaned)) continue

    const header = parsePromoBlockHeader(cleaned, options)
    if (header) {
      blockIndex += 1
      currentBlock = header
      continue
    }

    if (!currentBlock) {
      fileWarnings.push({
        code: 'unmatched',
        message: `Рядок ${entry.rowIndex} («${cleaned}») іде до першого заголовка з відсотком знижки і був пропущений`,
        severity: 'warning',
      })
      continue
    }

    const rowWarnings: ImportWarning[] = [
      ...currentBlock.warnings.map((w) => ({ ...w })),
      ...extractTextWarnings(raw),
    ]

    const { includeText, excludeTerms } = parseExclusionClause(cleaned)
    const barcodeSuffix = extractBarcodeSuffix(includeText)
    const includeTerms = includeText
      .replace(/\s+\d{4,5}$/, '') // suffix handled separately
      .split(/\s+/)
      .filter((t) => t.length >= 2)

    rows.push({
      rowIndex: entry.rowIndex,
      blockIndex,
      blockTitle: currentBlock.blockTitle,
      discountPercent: currentBlock.discountPercent,
      endCondition: currentBlock.endCondition,
      endsAt: currentBlock.endsAt,
      rawText: cleaned,
      includeText,
      includeTerms,
      excludeTerms,
      barcodeSuffix,
      brandHint: guessBrandHint(includeText),
      warnings: rowWarnings,
    })
  }

  return { kind, rows, warnings: fileWarnings }
}

export function parsePromotionsWorkbook(
  workbook: ExcelJS.Workbook,
  options: { now?: Date; defaultYear?: number } = {}
): ParsedPromotionsResult {
  const sheet = workbook.worksheets[0]
  if (!sheet) {
    return {
      kind: 'promotions',
      rows: [],
      warnings: [{ code: 'unmatched', message: 'Файл не містить жодного аркуша', severity: 'blocking' }],
    }
  }

  const MAX_PROMO_ROWS = 20_000
  const entries: Array<{ rowIndex: number; rawText: string; isHeaderHint?: boolean }> = []
  let processedRows = 0
  sheet.eachRow({ includeEmpty: false }, (row, r) => {
    if (processedRows >= MAX_PROMO_ROWS) return
    processedRows += 1
    const parts: string[] = []
    let isYellowHeader = false

    const maxCol = Math.min(Math.max(row.cellCount, 1), 8)
    for (let c = 1; c <= maxCol; c++) {
      const cell = row.getCell(c)
      const txt = cleanSpaces(extractCellText(cell.value))
      if (txt) parts.push(txt)

      const fill = cell.fill
      if (fill && fill.type === 'pattern' && fill.pattern !== 'none') {
        if (normalizeHexColor(fill.fgColor?.argb) === 'FFFF00') {
          isYellowHeader = true
        }
      }
    }

    if (parts.length > 0) {
      entries.push({
        rowIndex: r,
        rawText: parts.join(' '),
        isHeaderHint: isYellowHeader,
      })
    }
  })

  return parsePromoLines(entries, 'promotions', options)
}

export async function parsePromotionsBuffer(
  buffer: Buffer | ArrayBuffer,
  options: { now?: Date; defaultYear?: number } = {}
): Promise<ParsedPromotionsResult> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0])
  return parsePromotionsWorkbook(workbook, options)
}

export function parsePromotionsText(
  text: string,
  options: { now?: Date; defaultYear?: number } = {}
): ParsedPromotionsResult {
  const lines = text.split(/\r?\n/)
  const entries = lines.map((line, i) => ({
    rowIndex: i + 1,
    rawText: line,
  }))
  return parsePromoLines(entries, 'text_paste', options)
}
