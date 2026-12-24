import type { ImportWarning } from './types'

const CYRILLIC_RE = /[\u0400-\u04FF]/
const LATIN_RE = /[A-Za-z]/

export const KNOWN_TYPOS: Array<{ pattern: RegExp; fix: string; label: string }> = [
  { pattern: /закінчкнн[яю]/gi, fix: 'закінчення', label: 'закінчкння → закінчення' },
  { pattern: /аллютрей/gi, fix: 'алютрей', label: 'аллютрей → алютрей' },
  { pattern: /(?:^|[^\p{L}\p{N}])курув(?:$|[^\p{L}\p{N}])/giu, fix: 'курка', label: 'курув → курка' },
  { pattern: /\bexell\b/gi, fix: 'excell', label: 'EXELL → Excell' },
  { pattern: /\bchieck(en)?\b/gi, fix: 'chicken', label: 'chiecken → chicken' },
]

export const BRAND_ALIAS_MAP: Record<string, string> = {
  'фарміна': 'farmina',
  'фармина': 'farmina',
  'farmina': 'farmina',
  'віскас': 'whiskas',
  'вискас': 'whiskas',
  'whiskas': 'whiskas',
  'петімпекс': 'petimpex',
  'петимпекс': 'petimpex',
  'petimpex': 'petimpex',
  'монж': 'monge',
  'monge': 'monge',
  'гемон': 'gemon',
  'gemon': 'gemon',
  'сімба': 'simba',
  'симба': 'simba',
  'simba': 'simba',
  'мавсі': 'mavsy',
  'mavsy': 'mavsy',
  'роял канін': 'royal-canin',
  'роял': 'royal-canin',
  'royal canin': 'royal-canin',
  'пуріна': 'purina-pro-plan',
  'пурина': 'purina-pro-plan',
  'purina': 'purina-pro-plan',
  'purina pro plan': 'purina-pro-plan',
  'хілс': 'hills',
  'хіллс': 'hills',
  "hill's": 'hills',
  'hills': 'hills',
  'акана': 'acana',
  'acana': 'acana',
  'оріджен': 'orijen',
  'ориджен': 'orijen',
  'orijen': 'orijen',
  'педігрі': 'pedigree',
  'педигри': 'pedigree',
  'pedigree': 'pedigree',
  'кітікет': 'kitekat',
  'китикет': 'kitekat',
  'kitekat': 'kitekat',
  'тріксі': 'trixie',
  'trixie': 'trixie',
  'ферпласт': 'ferplast',
  'ferplast': 'ferplast',
  'савік': 'savic',
  'savic': 'savic',
}

export const STOP_TOKENS = new Set([
  'для', 'від', 'при', 'шт', 'кг', 'гр', 'г', 'мл', 'л', 'д', 'з', 'та', 'і', 'й', 'на', 'по', 'в', 'у',
])

export function cleanSpaces(input: string): string {
  return input.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim()
}

export function normalizeText(input: string): string {
  let out = cleanSpaces(input).toLowerCase()
  // Normalize units: "1,5 кг" -> "1.5кг", "85 гр" -> "85г"
  out = out.replace(/(\d+),(\d+)/g, '$1.$2')
  out = out.replace(/(\d+)\s*(гр|г|грамм?)(?=$|[^\p{L}\p{N}])/giu, '$1г')
  out = out.replace(/(\d+)\s*(кг|kg|кr)(?=$|[^\p{L}\p{N}])/giu, '$1кг')
  out = out.replace(/(\d+)\s*(мл|ml)(?=$|[^\p{L}\p{N}])/giu, '$1мл')
  out = out.replace(/аллютрей/gi, 'алютрей')
  out = out.replace(/(?:^|(?<=[^\p{L}\p{N}]))(вологий|волог|вол)(?=$|[^\p{L}\p{N}])/giu, 'волог')
  out = out.replace(/(?:^|(?<=[^\p{L}\p{N}]))(сухий|сух)(?=$|[^\p{L}\p{N}])/giu, 'сух')
  out = out.replace(/(?:^|(?<=[^\p{L}\p{N}]))(консерва|конс)(?=$|[^\p{L}\p{N}])/giu, 'конс')
  out = out.replace(/(?:^|(?<=[^\p{L}\p{N}]))(кошенята|кошенят|кош)(?=$|[^\p{L}\p{N}])/giu, 'кош')
  return out
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(/[^a-zA-Z0-9\u0400-\u04FF.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_TOKENS.has(t))
}

export function hasQuestionMarks(input: string): boolean {
  return /\?{2,}/.test(input)
}

export function detectMixedScriptTokens(input: string): string[] {
  const words = cleanSpaces(input).split(/[^a-zA-Z\u0400-\u04FF]+/)
  return words.filter((w) => w.length >= 2 && CYRILLIC_RE.test(w) && LATIN_RE.test(w))
}

export function detectTypos(input: string): string[] {
  const found: string[] = []
  for (const t of KNOWN_TYPOS) {
    if (t.pattern.test(input)) {
      found.push(t.label)
      t.pattern.lastIndex = 0
    }
  }
  return found
}

/**
 * Extracts trailing 4-5 digit barcode suffix (ignoring trailing `???` or punctuation).
 * Examples:
 * - "Фарміна дог 1,5 кг ... 44921" -> "44921"
 * - "Віскас ваг д/кош 8167" -> "8167"
 * - "Monge ... 35684 ???" -> "35684"
 * - "Del 80 г Суп ... 1551" -> "1551"
 */
export function extractBarcodeSuffix(input: string): string | null {
  const cleaned = cleanSpaces(input).replace(/[?!.,;:\s]+$/g, '')
  const m = cleaned.match(/(?:^|[\s,])(\d{4,5})$/)
  return m ? m[1] : null
}

/**
 * Splits a promo rule line into includeText and excludeTerms when "(окрім ...)" is present.
 * Example:
 *   "ВІСКАС пауч (окрім домашня птиця соус, яловичина соус, кошенята курка желе)"
 * -> { includeText: "ВІСКАС пауч", excludeTerms: ["домашня птиця соус", "яловичина соус", "кошенята курка желе"] }
 */
export function parseExclusionClause(raw: string): {
  includeText: string
  excludeTerms: string[]
} {
  const cleaned = cleanSpaces(raw).replace(/\?{2,}/g, '').trim()
  const parenMatch = cleaned.match(/^(.*?)\s*\(\s*(?:окрім|крім|кроме|за\s+винятком)\s+([^)]+)\)\s*$/i)
  if (parenMatch) {
    const excludeTerms = parenMatch[2]
      .split(/[,;]+/)
      .map((s) => cleanSpaces(s))
      .filter(Boolean)
    return {
      includeText: cleanSpaces(parenMatch[1]),
      excludeTerms,
    }
  }

  const inlineMatch = cleaned.match(/^(.*?)\s+(?:окрім|крім|кроме)\s+(.+)$/i)
  if (inlineMatch) {
    const excludeTerms = inlineMatch[2]
      .split(/[,;]+/)
      .map((s) => cleanSpaces(s))
      .filter(Boolean)
    return {
      includeText: cleanSpaces(inlineMatch[1]),
      excludeTerms,
    }
  }

  return { includeText: cleaned, excludeTerms: [] }
}

/**
 * Converts an Excel cell value representing an EAN-13 barcode into an exact digit string.
 */
export function normalizeBarcodeCell(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null
    return Math.trunc(value).toString()
  }
  if (typeof value === 'object' && value !== null && 'result' in value) {
    return normalizeBarcodeCell((value as { result: unknown }).result)
  }
  const str = cleanSpaces(String(value)).replace(/\.0+$/, '').replace(/\s+/g, '')
  if (!str) return null
  if (/^\d+$/.test(str)) return str
  const sci = Number(str)
  if (Number.isFinite(sci) && sci > 0 && /e\+/i.test(str)) {
    return BigInt(Math.round(sci)).toString()
  }
  return str.replace(/[^\d]/g, '') || null
}

/**
 * Validates EAN-8 / EAN-12 / EAN-13 check digit when length is standard.
 */
export function isValidEan(barcode: string): boolean {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(barcode)) return false
  const digits = barcode.split('').map(Number)
  const check = digits.pop()!
  let sum = 0
  const reversed = digits.reverse()
  for (let i = 0; i < reversed.length; i++) {
    sum += reversed[i] * (i % 2 === 0 ? 3 : 1)
  }
  const calc = (10 - (sum % 10)) % 10
  return calc === check
}

/**
 * Parses localized price strings like "1,563.00 грн", "1 563,00", 931.
 */
export function parsePriceCell(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null
  }
  if (typeof value === 'object' && value !== null && 'result' in value) {
    return parsePriceCell((value as { result: unknown }).result)
  }
  let s = cleanSpaces(String(value))
    .replace(/грн\.?|uah|₴/gi, '')
    .replace(/\s+/g, '')
  if (!s) return null

  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    // Whichever separator comes last is the decimal mark
    if (s.lastIndexOf('.') > s.lastIndexOf(',')) {
      s = s.replace(/,/g, '')
    } else {
      s = s.replace(/\./g, '').replace(',', '.')
    }
  } else if (hasComma) {
    // "1,563" / "1,234,567" (thousands) vs "133,50" / "0,500" (decimal)
    if (/^[1-9]\d{0,2}(?:,\d{3})+$/.test(s)) {
      s = s.replace(/,/g, '')
    } else {
      s = s.replace(',', '.')
    }
  }

  const num = Number(s)
  if (!Number.isFinite(num) || num < 0) return null
  return Math.round(num * 100) / 100
}

/**
 * Normalizes an Excel color ARGB string to uppercase 6-char RGB hex (e.g. "FFC3C3C3" -> "C3C3C3").
 */
export function normalizeHexColor(argb: string | undefined | null): string | null {
  if (!argb) return null
  const hex = argb.replace(/^#/, '').toUpperCase()
  if (hex.length === 8) return hex.slice(2)
  if (hex.length === 6) return hex
  return null
}

/**
 * Returns leading spaces count (indentation level used by 1C price-list exports).
 */
export function countLeadingSpaces(raw: string): number {
  const m = raw.replace(/\u00A0/g, ' ').match(/^ +/)
  return m ? m[0].length : 0
}

export function extractCellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray((value as { richText: Array<{ text: string }> }).richText)) {
      return (value as { richText: Array<{ text: string }> }).richText.map((p) => p.text).join('')
    }
    if ('result' in value) return extractCellText((value as { result: unknown }).result)
    if ('text' in value) return String((value as { text: unknown }).text)
  }
  return String(value)
}

export function extractTextWarnings(raw: string): ImportWarning[] {
  const warnings: ImportWarning[] = []
  if (hasQuestionMarks(raw)) {
    warnings.push({
      code: 'question_marks',
      message: 'У назві є позначка «???» — потрібна ручна перевірка',
      severity: 'blocking',
    })
  }
  const mixed = detectMixedScriptTokens(raw)
  if (mixed.length > 0) {
    warnings.push({
      code: 'mixed_script',
      message: `Змішані кириличні/латинські символи: ${mixed.join(', ')}`,
      severity: 'warning',
    })
  }
  const typos = detectTypos(raw)
  if (typos.length > 0) {
    warnings.push({
      code: 'typo_detected',
      message: `Можлива опечатка: ${typos.join(', ')}`,
      severity: 'info',
    })
  }
  return warnings
}
