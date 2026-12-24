import type ExcelJS from 'exceljs'
import { extractCellText, normalizeHexColor } from './normalize'

export type DetectedWorkbookKind = 'price_list' | 'promotions' | 'unknown'

export function detectWorkbookKind(workbook: ExcelJS.Workbook): DetectedWorkbookKind {
  const sheet = workbook.worksheets[0]
  if (!sheet) return 'unknown'

  let hasBarcodeHeader = false
  let hasPriceHeader = false
  let hasPromoTitle = false
  let hasPercentBlock = false
  let hasYellowFill = false
  let eanCount = 0

  const maxRows = Math.min(sheet.rowCount, 40)
  for (let r = 1; r <= maxRows; r++) {
    const row = sheet.getRow(r)
    row.eachCell({ includeEmpty: false }, (cell) => {
      const text = extractCellText(cell.value).trim().toLowerCase()
      if (!text) return

      if (text.includes('штрихкод') || text === 'barcode' || text === 'ean') {
        hasBarcodeHeader = true
      }
      if (text.includes('цена') || text.includes('ціна') || text.includes('роздрібна') || text === 'price') {
        hasPriceHeader = true
      }
      if (text.includes('акції') || text.includes('акции') || text === 'promotions') {
        hasPromoTitle = true
      }
      if (/^\d{1,2}\s*%/.test(text) || /\b\d{1,2}\s*%\s*(?:до|на\s+постій)/i.test(text)) {
        hasPercentBlock = true
      }
      if (/^\d{12,13}(?:\.0+)?$/.test(text.replace(/\s+/g, ''))) {
        eanCount += 1
      }

      const fill = cell.fill
      if (fill && fill.type === 'pattern' && fill.pattern !== 'none') {
        const hex = normalizeHexColor(fill.fgColor?.argb)
        if (hex === 'FFFF00' || hex === 'FFFF99' || hex === 'FFF2CC' || hex === 'FFE599') {
          hasYellowFill = true
        }
      }
    })
  }

  if ((hasBarcodeHeader && hasPriceHeader) || (eanCount >= 3 && hasPriceHeader)) {
    return 'price_list'
  }
  if (hasPromoTitle || (hasPercentBlock && hasYellowFill) || hasPercentBlock) {
    return 'promotions'
  }
  if (hasBarcodeHeader || eanCount >= 3) {
    return 'price_list'
  }
  return 'unknown'
}
