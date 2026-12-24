import ExcelJS from 'exceljs'
import { inferPetType } from './pet-types'
import type { ImportWarning, ParsedPriceListResult, ParsedPriceRow } from './types'
import {
  cleanSpaces,
  countLeadingSpaces,
  extractBarcodeSuffix,
  extractCellText,
  extractTextWarnings,
  isValidEan,
  normalizeBarcodeCell,
  normalizeHexColor,
  parsePriceCell,
} from './normalize'

function getCellBgHex(cell: ExcelJS.Cell): string | null {
  const fill = cell.fill
  if (!fill || fill.type !== 'pattern' || fill.pattern === 'none') return null
  const hex = normalizeHexColor(fill.fgColor?.argb)
  if (!hex || hex === 'FFFFFF' || hex === '000000') return null
  return hex
}

function isGrayHex(hex: string | null): boolean {
  if (!hex || hex.length !== 6) return false
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  return Math.abs(r - g) <= 12 && Math.abs(g - b) <= 12 && r >= 120 && r <= 245
}

function parseSourceDate(sheet: ExcelJS.Worksheet): string | null {
  const maxRows = Math.min(sheet.rowCount, 12)
  for (let r = 1; r <= maxRows; r++) {
    const row = sheet.getRow(r)
    for (let c = 1; c <= Math.min(row.cellCount + 2, 10); c++) {
      const txt = extractCellText(row.getCell(c).value)
      const m = txt.match(/(\d{2})\.(\d{2})\.(\d{4})/)
      if (m) {
        return `${m[3]}-${m[2]}-${m[1]}`
      }
    }
  }
  return null
}

interface ColumnMap {
  headerEndRow: number
  nameCol: number
  barcodeCol: number | null
  priceCol: number | null
  unitCol: number | null
  petCol: number | null
}

function detectColumns(sheet: ExcelJS.Worksheet): ColumnMap {
  let nameCol = 2
  let barcodeCol: number | null = 3
  let priceCol: number | null = 4
  let unitCol: number | null = 5
  let petCol: number | null = null
  let headerEndRow = 0
  let foundHeader = false

  const maxRows = Math.min(sheet.rowCount, 20)
  for (let r = 1; r <= maxRows; r++) {
    const row = sheet.getRow(r)
    const maxCol = Math.min(Math.max(row.cellCount, 8), 16)
    for (let c = 1; c <= maxCol; c++) {
      const txt = cleanSpaces(extractCellText(row.getCell(c).value)).toLowerCase()
      if (!txt) continue

      if (/^(?:вид тварини|тип тварини|тварина|для кого|вид животного|животное|pet type|pet|animal|категорія|категория|category)$/.test(txt)) {
        petCol = c
        headerEndRow = Math.max(headerEndRow, r)
        foundHeader = true
      } else if (txt.includes('номенклатура') || txt.includes('назва') || txt.includes('наименование') || txt.includes('товар')) {
        nameCol = c
        headerEndRow = Math.max(headerEndRow, r)
        foundHeader = true
      } else if (txt.includes('штрихкод') || txt === 'barcode' || txt === 'ean') {
        barcodeCol = c
        headerEndRow = Math.max(headerEndRow, r)
        foundHeader = true
      } else if (txt === 'цена' || txt === 'ціна' || txt === 'price' || txt.includes('роздрібна')) {
        if (!foundHeader || txt === 'цена' || txt === 'ціна' || txt === 'price') {
          priceCol = c
        }
        headerEndRow = Math.max(headerEndRow, r)
        foundHeader = true
      } else if (txt === 'ед.' || txt === 'ед' || txt === 'од.' || txt === 'од' || txt === 'unit') {
        unitCol = c
        headerEndRow = Math.max(headerEndRow, r)
        foundHeader = true
      }
    }
  }

  // Handle merged header row below e.g. B9:B10 + D9:E9 -> D10=Цена, E10=Ед.
  if (foundHeader && headerEndRow < sheet.rowCount) {
    const nextRow = sheet.getRow(headerEndRow + 1)
    let isSubHeader = false
    for (let c = 1; c <= 12; c++) {
      const txt = cleanSpaces(extractCellText(nextRow.getCell(c).value)).toLowerCase()
      if (txt === 'цена' || txt === 'ціна' || txt === 'price') {
        priceCol = c
        isSubHeader = true
      } else if (txt === 'ед.' || txt === 'ед' || txt === 'од.' || txt === 'од' || txt === 'unit') {
        unitCol = c
        isSubHeader = true
      }
    }
    if (isSubHeader) headerEndRow += 1
  }

  return { headerEndRow: foundHeader ? headerEndRow : 0, nameCol, barcodeCol, priceCol, unitCol, petCol }
}

const MAX_SHEET_ROWS = 20_000

export function parsePriceListWorkbook(workbook: ExcelJS.Workbook): ParsedPriceListResult {
  const sheet = workbook.worksheets[0]
  if (!sheet) {
    return {
      kind: 'price_list',
      sourceDate: null,
      rows: [],
      warnings: [{ code: 'missing_price', message: 'Файл не містить жодного аркуша', severity: 'blocking' }],
    }
  }

  const sourceDate = parseSourceDate(sheet)
  const cols = detectColumns(sheet)

  const rows: ParsedPriceRow[] = []
  const fileWarnings: ImportWarning[] = []
  const barcodeRows = new Map<string, number[]>()

  // Stack of hierarchy levels sorted by indent (and/or gray shade darkness)
  const hierarchyStack: Array<{ levelKey: number; label: string }> = []
  let processedRows = 0

  sheet.eachRow({ includeEmpty: false }, (row, r) => {
    if (r <= cols.headerEndRow) return
    if (processedRows >= MAX_SHEET_ROWS) return
    processedRows += 1

    const nameCell = row.getCell(cols.nameCol)
    const rawName = extractCellText(nameCell.value)
    const name = cleanSpaces(rawName)
    if (!name) return

    const barcodeRaw = cols.barcodeCol ? row.getCell(cols.barcodeCol).value : null
    const priceRaw = cols.priceCol ? row.getCell(cols.priceCol).value : null
    const unitRaw = cols.unitCol ? row.getCell(cols.unitCol).value : null

    const barcode = normalizeBarcodeCell(barcodeRaw)
    const price = parsePriceCell(priceRaw)
    const unit = cleanSpaces(extractCellText(unitRaw)).toLowerCase() || null

    const bgHex = getCellBgHex(nameCell)
    const isGrayGroup = isGrayHex(bgHex)
    const looksLikeProduct = Boolean(
      unit ||
        extractBarcodeSuffix(name) ||
        /\d+(?:[.,]\d+)?\s*(?:кг|г|гр|мл|л|kg|g|ml|l|шт)(?!\p{L})/iu.test(name)
    )
    const isHeaderRow =
      !barcode &&
      price === null &&
      (isGrayGroup || (!looksLikeProduct && countLeadingSpaces(rawName) <= 12))

    if (isHeaderRow) {
      const indent = countLeadingSpaces(rawName)
      // Use gray shade luminance if available so darker gray = higher level
      const shadeLevel = bgHex ? parseInt(bgHex.slice(0, 2), 16) : 150 + indent * 5
      const levelKey = Math.round(indent * 10 + shadeLevel * 0.1)

      while (hierarchyStack.length > 0 && hierarchyStack[hierarchyStack.length - 1].levelKey >= levelKey) {
        hierarchyStack.pop()
      }
      hierarchyStack.push({ levelKey, label: name })
      return
    }

    const warnings: ImportWarning[] = extractTextWarnings(rawName)

    if (price === null || price <= 0) {
      warnings.push({
        code: 'missing_price',
        message: 'Відсутня або нульова ціна',
        severity: 'blocking',
      })
    }

    if (barcode) {
      if (!isValidEan(barcode)) {
        warnings.push({
          code: 'invalid_ean',
          message: `Нестандартний або невалідний EAN-штрихкод: ${barcode}`,
          severity: 'warning',
        })
      }
      const list = barcodeRows.get(barcode) ?? []
      list.push(r)
      barcodeRows.set(barcode, list)
    }

    // Real-world quirk in 1C exports: loose/weight product ("ваг") marked as "шт" instead of "кг"
    if (/(?:^|[^\p{L}\p{N}])ваг(?:$|[^\p{L}\p{N}])/iu.test(name) && unit === 'шт') {
      warnings.push({
        code: 'unit_weight_mismatch',
        message: 'Ваговий товар («ваг»), але одиниця виміру вказана як «шт» замість «кг»',
        severity: 'warning',
      })
    }

    const supplier = hierarchyStack[0]?.label ?? null
    const group = hierarchyStack.length >= 2 ? hierarchyStack[1].label : null
    const brandLabel = hierarchyStack.length >= 3 ? hierarchyStack[hierarchyStack.length - 1].label : hierarchyStack[hierarchyStack.length - 1]?.label ?? null

    const petCell = cols.petCol ? extractCellText(row.getCell(cols.petCol).value) : null
    const explicitPet = inferPetType(petCell)
    const inferredPet = explicitPet.candidates.length ? explicitPet : inferPetType(name, hierarchyStack.map(h => h.label).join(" "))

    rows.push({
      rowIndex: r,
      rawName,
      name,
      barcode,
      barcodeSuffix: extractBarcodeSuffix(name),
      price,
      unit,
      supplier,
      group,
      brandLabel,
      petInference: inferredPet,
      warnings,
    })
  })

  // Flag duplicate barcodes across rows
  for (const [barcode, rowNums] of barcodeRows.entries()) {
    if (rowNums.length > 1) {
      fileWarnings.push({
        code: 'duplicate_barcode',
        message: `Дублікат штрихкоду ${barcode} у рядках: ${rowNums.join(', ')}`,
        severity: 'warning',
      })
      for (const row of rows) {
        if (row.barcode === barcode) {
          row.warnings.push({
            code: 'duplicate_barcode',
            message: `Штрихкод ${barcode} повторюється (рядки ${rowNums.join(', ')})`,
            severity: 'blocking',
          })
        }
      }
    }
  }

  return {
    kind: 'price_list',
    sourceDate,
    rows,
    warnings: fileWarnings,
  }
}

export async function parsePriceListBuffer(buffer: Buffer | ArrayBuffer): Promise<ParsedPriceListResult> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0])
  return parsePriceListWorkbook(workbook)
}
