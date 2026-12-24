import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import {
  calculateEffectivePrice,
  detectWorkbookKind,
  isPriceJumpHigh,
  isValidEan,
  matchPriceRow,
  matchPromoRule,
  parseExclusionClause,
  parsePriceCell,
  parsePriceListWorkbook,
  parsePromoBlockHeader,
  parsePromotionsText,
  parsePromotionsWorkbook,
  type CatalogIndex,
} from '../index'
import { buildImportHref, resolveImportReturnTarget, sanitizeImportFrom } from '../navigation'
import { kyivEndOfDayFromInput } from '../../format'

function buildSamplePriceListWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('TDSheet')

  ws.getCell('B1').value = 'Прайс-лист'
  ws.getCell('B3').value = 'ВетАптека'
  ws.getCell('B6').value = 'Цены указаны на 27.07.2026'

  ws.mergeCells('B9:B10')
  ws.mergeCells('C9:C10')
  ws.mergeCells('D9:E9')
  ws.getCell('B9').value = 'Ценовая группа/ Номенклатура/ Характеристика номенклатуры'
  ws.getCell('C9').value = 'Штрихкод'
  ws.getCell('D9').value = 'роздрібна'
  ws.getCell('D10').value = 'Цена'
  ws.getCell('E10').value = 'Ед.'

  const groupRows: Array<[number, string, string]> = [
    [12, '    ТРІПЛЕКС', 'FFC3C3C3'],
    [13, '        КОРМА, ЛАСОЩІ', 'FFD2D2D2'],
    [14, '            ФАРМІНА', 'FFE6E6E6'],
  ]
  for (const [r, label, color] of groupRows) {
    const cell = ws.getCell(`B${r}`)
    cell.value = label
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } }
  }

  // Row 15: normal EAN-13 + formatted price
  ws.getCell('B15').value = '                Фарміна дог 1,5 кг сух N&D GF WHITE PUPPY MINI біла ш-сть 44921'
  ws.getCell('C15').value = 8010276044921
  ws.getCell('D15').value = '1,563.00 грн'
  ws.getCell('E15').value = 'шт'

  // Row 16: weight product wrongly marked "шт"
  ws.getCell('B16').value = '                Фарміна дог ваг сух N&D TROPICAL SELECT LAMB AD MINI (5кг), 1кг 42323'
  ws.getCell('C16').value = 8010276042323
  ws.getCell('D16').value = 415
  ws.getCell('E16').value = 'шт'

  // Row 17: "???" uncertainty marker + mixed Cyrillic/Latin "12кr"
  ws.getCell('B17').value = '                Фарміна дог ваг N&D Quinoa Skin&Coat перепел (12кr), 1 кг 35684 ???'
  ws.getCell('C17').value = 8010276035684
  ws.getCell('D17').value = 506
  ws.getCell('E17').value = 'кг'

  // Row 18: duplicate barcode of row 15
  ws.getCell('B18').value = '                Фарміна дублікат 44921'
  ws.getCell('C18').value = 8010276044921
  ws.getCell('D18').value = 1563
  ws.getCell('E18').value = 'шт'

  return wb
}

function buildSamplePromotionsWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('TDSheet')

  ws.getCell('A1').value = 'АКЦІЇ'
  const yellow = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFFF00' } }
  const pale = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFFF99' } }

  const lines: Array<[number, string, boolean]> = [
    [3, '15% до 10.03', true],
    [4, 'Віскас ваг д/кош 8167', false],
    [5, 'ВІСКАС пауч (окрім домашня птиця соус, яловичина соус, кошенята курка желе)', false],
    [8, '40% до закінчкння залишків', true],
    [9, 'ПЕТІМПЕКС', false],
    [12, '50% до закінчкння залишків', true],
    [13, 'Monge LCE CAT 100 г аллютрей Fresh лосось  ???', false],
    [14, 'Del 80 г Суп кот кур/томат/шпинат 1551', false],
    [17, '10% на постійній основі', true],
    [18, 'ФАРМІНА', false],
  ]

  for (const [r, text, isHeader] of lines) {
    const cell = ws.getCell(`A${r}`)
    cell.value = text
    cell.fill = isHeader ? yellow : pale
  }

  return wb
}

const sampleCatalog: CatalogIndex = {
  brands: [
    { id: 1, name: 'Farmina', slug: 'farmina' },
    { id: 2, name: 'Whiskas', slug: 'whiskas' },
    { id: 3, name: 'PetImpex', slug: 'petimpex' },
    { id: 4, name: 'Monge', slug: 'monge' },
  ],
  aliases: [
    { entity_type: 'brand', raw_text: 'фарміна', brand_id: 1, product_id: null },
    { entity_type: 'brand', raw_text: 'віскас', brand_id: 2, product_id: null },
    { entity_type: 'brand', raw_text: 'петімпекс', brand_id: 3, product_id: null },
    { entity_type: 'product', raw_text: 'Del 80 г Суп кот кур/томат/шпинат 1551', brand_id: null, product_id: 105 },
  ],
  products: [
    {
      id: 101,
      sku: 'FM-44921',
      barcode: '8010276044921',
      name: 'Farmina N&D GF White Puppy Mini 1,5 кг',
      price: 1500,
      base_price: 1500,
      compare_at_price: null,
      stock_qty: 10,
      unit: 'шт',
      brand_id: 1,
      category_id: 1,
      external_group: 'КОРМА, ЛАСОЩІ',
      active_promotion_id: null,
      is_active: true,
    },
    {
      id: 102,
      sku: 'WH-8167',
      barcode: '5900951008167',
      name: 'Whiskas ваг для кошенят курка',
      price: 180,
      base_price: 180,
      compare_at_price: null,
      stock_qty: 20,
      unit: 'кг',
      brand_id: 2,
      category_id: 1,
      external_group: null,
      active_promotion_id: null,
      is_active: true,
    },
    {
      id: 103,
      sku: 'WH-P-1',
      barcode: '5900951011111',
      name: 'Whiskas пауч з індичкою в желе 85 г',
      price: 25,
      base_price: 25,
      compare_at_price: null,
      stock_qty: 40,
      unit: 'шт',
      brand_id: 2,
      category_id: 1,
      external_group: null,
      active_promotion_id: null,
      is_active: true,
    },
    {
      id: 104,
      sku: 'WH-P-2',
      barcode: '5900951022222',
      name: 'Whiskas пауч домашня птиця соус 85 г',
      price: 25,
      base_price: 25,
      compare_at_price: null,
      stock_qty: 40,
      unit: 'шт',
      brand_id: 2,
      category_id: 1,
      external_group: null,
      active_promotion_id: null,
      is_active: true,
    },
    {
      id: 105,
      sku: 'DEL-1551',
      barcode: '4000000001551',
      name: 'DeliBakie суп для котів курка томат шпинат 80 г',
      price: 60,
      base_price: 60,
      compare_at_price: null,
      stock_qty: 12,
      unit: 'шт',
      brand_id: null,
      category_id: 1,
      external_group: null,
      active_promotion_id: null,
      is_active: true,
    },
  ],
}

test('detects workbook formats accurately', () => {
  assert.equal(detectWorkbookKind(buildSamplePriceListWorkbook()), 'price_list')
  assert.equal(detectWorkbookKind(buildSamplePromotionsWorkbook()), 'promotions')
})

test('parses localized prices and validates EAN-13', () => {
  assert.equal(parsePriceCell('1,563.00 грн'), 1563)
  assert.equal(parsePriceCell('1 563,50 грн'), 1563.5)
  assert.equal(parsePriceCell('1,563'), 1563)
  assert.equal(parsePriceCell('12,345,678'), 12345678)
  assert.equal(parsePriceCell('0,500'), 0.5)
  assert.equal(parsePriceCell(931), 931)
  assert.equal(isValidEan('8010276044921'), true)
  assert.equal(isValidEan('12345'), false)
})

test('kyivEndOfDayFromInput rejects invalid calendar dates and accepts leap day', () => {
  assert.throws(() => kyivEndOfDayFromInput('2027-02-31'))
  assert.throws(() => kyivEndOfDayFromInput('2027-02-29'))
  assert.ok(kyivEndOfDayFromInput('2028-02-29').startsWith('2028-02-29T21:59:59'))
  assert.ok(kyivEndOfDayFromInput('2027-07-15').startsWith('2027-07-15T20:59:59'))
})

test('parses hierarchical 1C price list and flags real anomalies', () => {
  const result = parsePriceListWorkbook(buildSamplePriceListWorkbook())
  assert.equal(result.sourceDate, '2026-07-27')
  assert.equal(result.rows.length, 4)

  const row15 = result.rows[0]
  assert.equal(row15.supplier, 'ТРІПЛЕКС')
  assert.equal(row15.group, 'КОРМА, ЛАСОЩІ')
  assert.equal(row15.brandLabel, 'ФАРМІНА')
  assert.equal(row15.barcode, '8010276044921')
  assert.equal(row15.barcodeSuffix, '44921')
  assert.equal(row15.price, 1563)
  assert.ok(row15.warnings.some((w) => w.code === 'duplicate_barcode'))

  const row16 = result.rows[1]
  assert.ok(row16.warnings.some((w) => w.code === 'unit_weight_mismatch'))

  const row17 = result.rows[2]
  assert.ok(row17.warnings.some((w) => w.code === 'question_marks'))
  assert.ok(row17.warnings.some((w) => w.code === 'mixed_script'))
  assert.equal(row17.barcodeSuffix, '35684')
})

test('parses promotions workbook including typos, missing year, ???, and exclusions', () => {
  const now = new Date('2026-12-23T12:00:00Z')
  const result = parsePromotionsWorkbook(buildSamplePromotionsWorkbook(), { now })
  assert.equal(result.rows.length, 6)

  const whiskasPouch = result.rows[1]
  assert.equal(whiskasPouch.discountPercent, 15)
  assert.equal(whiskasPouch.endCondition, 'date')
  assert.ok(whiskasPouch.endsAt?.startsWith('2027-03-10'))
  assert.ok(whiskasPouch.warnings.some((w) => w.code === 'missing_year'))
  assert.deepEqual(whiskasPouch.excludeTerms, [
    'домашня птиця соус',
    'яловичина соус',
    'кошенята курка желе',
  ])

  const petimpex = result.rows[2]
  assert.equal(petimpex.discountPercent, 40)
  assert.equal(petimpex.endCondition, 'while_in_stock')
  assert.ok(petimpex.warnings.some((w) => w.code === 'typo_detected'))

  const monge = result.rows[3]
  assert.equal(monge.discountPercent, 50)
  assert.ok(monge.warnings.some((w) => w.code === 'question_marks'))

  const farmina = result.rows[5]
  assert.equal(farmina.discountPercent, 10)
  assert.equal(farmina.endCondition, 'permanent')
})

test('text paste parser matches xlsx rules identically', () => {
  const now = new Date('2026-12-23T12:00:00Z')
  const text = `
    15% до 10.03
    ВІСКАС пауч (окрім домашня птиця соус, яловичина соус)
    10% на постійній основі
    ФАРМІНА
  `
  const res = parsePromotionsText(text, { now })
  assert.equal(res.rows.length, 2)
  assert.deepEqual(res.rows[0].excludeTerms, ['домашня птиця соус', 'яловичина соус'])
  assert.equal(res.rows[1].endCondition, 'permanent')
  assert.equal(res.rows[1].discountPercent, 10)
})

test('parses exclusion clauses and block headers', () => {
  const parsed = parseExclusionClause('ВІСКАС пауч (окрім домашня птиця соус, яловичина соус)')
  assert.equal(parsed.includeText, 'ВІСКАС пауч')
  assert.equal(parsed.excludeTerms.length, 2)

  const header = parsePromoBlockHeader('40% до закінчкння залишків')
  assert.equal(header?.discountPercent, 40)
  assert.equal(header?.endCondition, 'while_in_stock')
})

test('matcher handles exact barcode, aliases, exclusions, and blocks ambiguous/??? rows', () => {
  const priceRes = parsePriceListWorkbook(buildSamplePriceListWorkbook())
  const m1 = matchPriceRow(priceRes.rows[0], sampleCatalog)
  assert.equal(m1.status, 'exact')
  assert.equal(m1.matchedProductId, 101)
  // Duplicate barcode warning blocks auto-approval
  assert.equal(m1.approved, false)

  const promoRes = parsePromotionsWorkbook(buildSamplePromotionsWorkbook(), {
    now: new Date('2026-12-23T12:00:00Z'),
  })

  // Whiskas pouch with exclusions includes product 103 and excludes 104
  const mPouch = matchPromoRule(promoRes.rows[1], sampleCatalog)
  assert.ok(mPouch.matchedProductIds.includes(103))
  assert.ok(!mPouch.matchedProductIds.includes(104))
  assert.equal(mPouch.approved, false)

  // Learned alias matches Del 1551 directly
  const mDel = matchPromoRule(promoRes.rows[4], sampleCatalog)
  assert.equal(mDel.matchedProductId, 105)
  assert.equal(mDel.status, 'alias')
  assert.equal(mDel.approved, true)

  // Brand-wide Farmina matches product 101 permanently
  const farminaOnly = parsePromotionsText('10% на постійній основі\nФАРМІНА').rows[0]
  const mF = matchPromoRule(farminaOnly, sampleCatalog)
  assert.equal(mF.matchedBrandId, 1)
  assert.deepEqual(mF.matchedProductIds, [101])
  assert.equal(mF.approved, true)

  // ??? row never auto-approves
  const mMonge = matchPromoRule(promoRes.rows[3], sampleCatalog)
  assert.equal(mMonge.approved, false)
})

test('pricing engine prevents double-discounting and resolves conflicts properly', () => {
  const promos = [
    { promotionId: 1, discountPercent: 10, targetType: 'brand' as const, priority: 0 },
    { promotionId: 2, discountPercent: 15, targetType: 'product' as const, priority: 0 },
  ]

  const first = calculateEffectivePrice(1000, promos, { conflictMode: 'highest_discount', roundingMode: 'integer' })
  assert.equal(first.price, 850)
  assert.equal(first.compareAtPrice, 1000)
  assert.equal(first.hasConflict, true)

  // Calling again with the SAME basePrice produces exact same 850 (never 723)
  const second = calculateEffectivePrice(1000, promos, { conflictMode: 'highest_discount', roundingMode: 'integer' })
  assert.equal(second.price, 850)

  // Specific priority mode picks product rule even when lower percent
  const spec = calculateEffectivePrice(
    1000,
    [
      { promotionId: 1, discountPercent: 20, targetType: 'brand' as const, priority: 0 },
      { promotionId: 2, discountPercent: 10, targetType: 'product' as const, priority: 0 },
    ],
    { conflictMode: 'specific_priority', roundingMode: 'exact' }
  )
  assert.equal(spec.price, 900)

  // Restores basePrice when promos list is empty
  const restored = calculateEffectivePrice(1000, [])
  assert.equal(restored.price, 1000)
  assert.equal(restored.compareAtPrice, null)

  // High price jump detector
  assert.equal(isPriceJumpHigh(1000, 1350), true)
  assert.equal(isPriceJumpHigh(1000, 1100), false)
})

test('import navigation resolves return target safely and prevents open redirects', () => {
  assert.equal(resolveImportReturnTarget({ from: '/admin/products' }).href, '/admin/products')
  assert.equal(resolveImportReturnTarget({ from: '/admin/sync' }).href, '/admin/sync')
  assert.equal(resolveImportReturnTarget({ from: '/admin/brands' }).href, '/admin/brands')
  // Fallback from mode or batchKind when `from` is missing
  assert.equal(resolveImportReturnTarget({ mode: 'price_list' }).href, '/admin/products')
  assert.equal(resolveImportReturnTarget({ batchKind: 'price_list' }).href, '/admin/products')
  assert.equal(resolveImportReturnTarget({ batchKind: 'promotions' }).href, '/admin/promotions')
  // Open-redirect protection
  assert.equal(sanitizeImportFrom('https://evil.com'), null)
  assert.equal(sanitizeImportFrom('//evil.com'), null)
  assert.equal(resolveImportReturnTarget({ from: 'https://evil.com' }).href, '/admin/promotions')
  assert.equal(
    buildImportHref({ batch: 'abc', mode: 'price_list', from: '/admin/products' }),
    '/admin/promotions/import?batch=abc&mode=price_list&from=%2Fadmin%2Fproducts'
  )
  assert.equal(
    buildImportHref({ batch: 'abc', from: 'https://evil.com' }),
    '/admin/promotions/import?batch=abc'
  )
})

test('rejects invalid calendar dates like 31.02 instead of silently rolling over', () => {
  const invalid = parsePromoBlockHeader('15% до 31.02', {
    now: new Date('2026-12-23T12:00:00Z'),
  })
  assert.equal(invalid?.endsAt, null)
  assert.ok(invalid?.warnings.some((w) => w.severity === 'blocking'))
})

test('pet classification handles abbreviations, species synonyms, ambiguity and catalog fallback', async () => {
  const { inferPetType, chooseImportCategory } = await import('../pet-types')
  assert.equal(inferPetType('Фарміна кот. сух').petType, 'cat')
  assert.equal(inferPetType('Кот корм').petType, 'cat')
  assert.equal(inferPetType('Котчий корм').petType, 'cat')
  assert.equal(inferPetType('Котячий корм').petType, 'cat')
  assert.equal(inferPetType('Фарміна дог сух').petType, 'dog')
  assert.equal(inferPetType('Собачий корм').petType, 'dog')
  assert.equal(inferPetType('Пташиний корм').petType, 'bird')
  assert.equal(inferPetType('Kitten Salmon').petType, 'cat')
  assert.equal(inferPetType('Корм для папуг').petType, 'bird')
  assert.equal(inferPetType('Для рибок').petType, 'aquatic')
  assert.equal(inferPetType('Хом’як, клітка').petType, 'small_pet')
  assert.equal(inferPetType('Тераріум').petType, 'reptile')
  assert.equal(inferPetType('Котлети з рибою').petType, null)
  assert.equal(inferPetType('category dogmatic catfish').petType, null)
  assert.equal(inferPetType('Корм для собак і котів').petType, null)
  assert.deepEqual(inferPetType('Корм для собак і котів').candidates, ['dog', 'cat'])
  assert.equal(inferPetType('Фарміна 1,5кг', 'Корм для котів').petType, 'cat')
  assert.equal(inferPetType('Собачий корм', 'Собакам', 'cat').petType, 'cat')
  const categories = [
    { id: 1, slug: 'dry-food', pet_type: 'dog' },
    { id: 2, slug: 'cat-dry-food', pet_type: 'cat' },
    { id: 3, slug: 'pet-cat-other', pet_type: 'cat' },
    { id: 4, slug: 'pet-small-pet-other', pet_type: 'small_pet' },
  ]
  assert.equal(chooseImportCategory(categories, 'cat', 'Кот сух')?.id, 2)
  assert.equal(chooseImportCategory(categories, 'cat', 'Кот інші товари')?.id, 3)
  assert.equal(chooseImportCategory(categories, 'small_pet', 'Клітка')?.id, 4)
  assert.equal(chooseImportCategory(categories, 'bird', 'Птах') ?? null, null)
  assert.equal(parsePriceListWorkbook(buildSamplePriceListWorkbook()).rows[0].petInference?.petType, 'dog')
})

test('explicit animal Excel column wins, blanks and unknown values fall back to name', () => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Прайс')
  sheet.addRow(['Назва', 'Штрихкод', 'Ціна', 'Од.', 'Вид тварини'])
  sheet.addRow(['Корм без позначення виду', '12345678', 12, 'шт', 'Котам'])
  sheet.addRow(['Котячий корм', '12345679', 12, 'шт', 'не визначено'])
  sheet.addRow(['Корм для котів', '12345680', 12, 'шт', 'Собакам'])
  assert.deepEqual(parsePriceListWorkbook(workbook).rows.map(r => r.petInference?.petType), ['cat', 'cat', 'dog'])
})
