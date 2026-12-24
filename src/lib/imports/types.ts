import type { PetInference } from './pet-types'

export type ImportKind = 'price_list' | 'promotions' | 'text_paste'

export type EndCondition = 'date' | 'while_in_stock' | 'permanent'

export type ConflictMode = 'highest_discount' | 'specific_priority'

export type RoundingMode = 'integer' | 'half_uah' | 'exact'

export type ImportWarningCode =
  | 'question_marks'
  | 'missing_year'
  | 'unit_weight_mismatch'
  | 'mixed_script'
  | 'price_jump_high'
  | 'duplicate_barcode'
  | 'invalid_ean'
  | 'missing_price'
  | 'promo_overlap'
  | 'typo_detected'
  | 'ambiguous_match'
  | 'unmatched'
  | 'duplicate_file'
  | 'expired_date'

export interface ImportWarning {
  code: ImportWarningCode
  message: string
  severity: 'info' | 'warning' | 'blocking'
}

export interface ParsedPriceRow {
  rowIndex: number
  rawName: string
  name: string
  barcode: string | null
  barcodeSuffix: string | null
  price: number | null
  unit: string | null
  supplier: string | null
  group: string | null
  brandLabel: string | null
  petInference?: PetInference
  warnings: ImportWarning[]
}

export interface ParsedPriceListResult {
  kind: 'price_list'
  sourceDate: string | null
  rows: ParsedPriceRow[]
  warnings: ImportWarning[]
}

export interface ParsedPromoRule {
  rowIndex: number
  blockIndex: number
  blockTitle: string
  discountPercent: number
  endCondition: EndCondition
  endsAt: string | null
  rawText: string
  includeText: string
  includeTerms: string[]
  excludeTerms: string[]
  barcodeSuffix: string | null
  brandHint: string | null
  warnings: ImportWarning[]
}

export interface ParsedPromotionsResult {
  kind: 'promotions' | 'text_paste'
  rows: ParsedPromoRule[]
  warnings: ImportWarning[]
}

export interface CatalogProduct {
  id: number
  sku: string
  barcode: string | null
  name: string
  price: number
  base_price: number | null
  compare_at_price: number | null
  stock_qty: number
  unit: string | null
  brand_id: number | null
  category_id: number | null
  external_group: string | null
  active_promotion_id: number | null
  is_active: boolean
}

export interface CatalogBrand {
  id: number
  name: string
  slug: string
}

export interface CatalogAlias {
  entity_type: 'brand' | 'product'
  raw_text: string
  brand_id: number | null
  product_id: number | null
}

export type MatchStatus =
  | 'exact'
  | 'alias'
  | 'fuzzy'
  | 'ambiguous'
  | 'unmatched'
  | 'conflict'
  | 'ignored'

export interface CandidateMatch {
  productId: number
  name: string
  sku: string
  barcode: string | null
  score: number
}

export interface MatchOutcome {
  status: MatchStatus
  confidence: number
  matchedProductId: number | null
  matchedBrandId: number | null
  matchedProductIds: number[]
  candidates: CandidateMatch[]
  warnings: ImportWarning[]
  approved: boolean
}

export interface ImportOptions {
  conflictMode: ConflictMode
  roundingMode: RoundingMode
  createNewAsDrafts: boolean
  defaultYear?: number
}

export const DEFAULT_IMPORT_OPTIONS: ImportOptions = {
  conflictMode: 'highest_discount',
  roundingMode: 'integer',
  createNewAsDrafts: false,
}
