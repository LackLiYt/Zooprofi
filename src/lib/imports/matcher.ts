import type {
  CatalogAlias,
  CatalogBrand,
  CatalogProduct,
  ImportWarning,
  MatchOutcome,
  ParsedPriceRow,
  ParsedPromoRule,
} from './types'
import {
  BRAND_ALIAS_MAP,
  cleanSpaces,
  normalizeText,
  tokenize,
} from './normalize'

export interface CatalogIndex {
  products: CatalogProduct[]
  brands: CatalogBrand[]
  aliases: CatalogAlias[]
}

function buildBrandLookup(brands: CatalogBrand[], aliases: CatalogAlias[]) {
  const bySlug = new Map<string, CatalogBrand>()
  const byNormName = new Map<string, CatalogBrand>()
  const aliasToBrandId = new Map<string, number>()

  for (const b of brands) {
    bySlug.set(b.slug.toLowerCase(), b)
    byNormName.set(normalizeText(b.name), b)
    byNormName.set(b.name.toLowerCase().trim(), b)
  }

  for (const a of aliases) {
    if (a.entity_type === 'brand' && a.brand_id) {
      aliasToBrandId.set(normalizeText(a.raw_text), a.brand_id)
      aliasToBrandId.set(cleanSpaces(a.raw_text).toLowerCase(), a.brand_id)
    }
  }

  return function resolveBrandId(raw: string | null | undefined): number | null {
    if (!raw) return null
    const lower = cleanSpaces(raw).toLowerCase()
    const norm = normalizeText(raw)

    if (aliasToBrandId.has(norm)) return aliasToBrandId.get(norm)!
    if (aliasToBrandId.has(lower)) return aliasToBrandId.get(lower)!
    if (byNormName.has(norm)) return byNormName.get(norm)!.id
    if (byNormName.has(lower)) return byNormName.get(lower)!.id

    const mappedSlug = BRAND_ALIAS_MAP[lower] ?? BRAND_ALIAS_MAP[norm]
    if (mappedSlug && bySlug.has(mappedSlug)) {
      return bySlug.get(mappedSlug)!.id
    }

    // Try prefix match for brand names
    for (const [aliasKey, slug] of Object.entries(BRAND_ALIAS_MAP)) {
      if (lower.startsWith(aliasKey) && bySlug.has(slug)) {
        return bySlug.get(slug)!.id
      }
    }
    return null
  }
}

export function productMatchesAllTokens(haystack: string, phrase: string): boolean {
  const normHay = normalizeText(haystack)
  const tokens = tokenize(phrase)
  if (tokens.length === 0) return false
  return tokens.every((tok) => {
    if (normHay.includes(tok)) return true
    if (tok.length >= 6) return normHay.includes(tok.slice(0, tok.length - 2))
    if (tok.length === 5) return normHay.includes(tok.slice(0, 4))
    return false
  })
}

function tokenOverlapScore(queryTokens: string[], targetTokens: Set<string>, targetNorm: string): number {
  if (queryTokens.length === 0) return 0
  let matched = 0
  for (const qt of queryTokens) {
    if (targetTokens.has(qt) || targetNorm.includes(qt)) {
      matched += 1
    } else if (qt.length >= 4) {
      // Partial stem match for Ukrainian/Russian inflections (e.g. "лосось"/"лосося", "курка"/"курки")
      const stem = qt.slice(0, Math.max(4, qt.length - 2))
      if (targetNorm.includes(stem)) {
        matched += 0.75
      }
    }
  }
  return matched / queryTokens.length
}

function hasBlockingWarning(warnings: ImportWarning[]): boolean {
  return warnings.some((w) => w.severity === 'blocking' || w.code === 'unit_weight_mismatch')
}

export function matchPriceRow(
  row: ParsedPriceRow,
  index: CatalogIndex
): MatchOutcome {
  const resolveBrandId = buildBrandLookup(index.brands, index.aliases)
  const matchedBrandId = resolveBrandId(row.brandLabel) ?? resolveBrandId(row.name.split(/\s+/)[0])
  const warnings: ImportWarning[] = [...row.warnings]

  const normRowName = normalizeText(row.name)
  const productAliases = index.aliases.filter((a) => a.entity_type === 'product' && a.product_id)

  // 1. Exact barcode
  if (row.barcode) {
    const exactBarcode = index.products.find((p) => p.barcode && p.barcode === row.barcode)
    if (exactBarcode) {
      return {
        status: 'exact',
        confidence: 1,
        matchedProductId: exactBarcode.id,
        matchedBrandId: exactBarcode.brand_id ?? matchedBrandId,
        matchedProductIds: [exactBarcode.id],
        candidates: [{ productId: exactBarcode.id, name: exactBarcode.name, sku: exactBarcode.sku, barcode: exactBarcode.barcode, score: 1 }],
        warnings,
        approved: !hasBlockingWarning(warnings),
      }
    }

    // 2. Exact SKU == barcode
    const exactSku = index.products.find((p) => p.sku === row.barcode)
    if (exactSku) {
      return {
        status: 'exact',
        confidence: 1,
        matchedProductId: exactSku.id,
        matchedBrandId: exactSku.brand_id ?? matchedBrandId,
        matchedProductIds: [exactSku.id],
        candidates: [{ productId: exactSku.id, name: exactSku.name, sku: exactSku.sku, barcode: exactSku.barcode, score: 1 }],
        warnings,
        approved: !hasBlockingWarning(warnings),
      }
    }
  }

  // 3. Learned product alias
  const alias = productAliases.find((a) => normalizeText(a.raw_text) === normRowName)
  if (alias?.product_id) {
    const target = index.products.find((p) => p.id === alias.product_id)
    if (target) {
      return {
        status: 'alias',
        confidence: 0.98,
        matchedProductId: target.id,
        matchedBrandId: target.brand_id ?? matchedBrandId,
        matchedProductIds: [target.id],
        candidates: [{ productId: target.id, name: target.name, sku: target.sku, barcode: target.barcode, score: 0.98 }],
        warnings,
        approved: !hasBlockingWarning(warnings),
      }
    }
  }

  // 4. Barcode suffix (4-5 trailing digits) + fuzzy token scoring
  const queryTokens = tokenize(row.name.replace(/\s+\d{4,5}$/, ''))
  const scored = index.products
    .map((p) => {
      const hay = `${p.name} ${p.sku} ${p.barcode ?? ''}`
      const pNorm = normalizeText(hay)
      const pTokens = new Set(tokenize(hay))
      let score = tokenOverlapScore(queryTokens, pTokens, pNorm) * 0.7

      if (matchedBrandId && p.brand_id === matchedBrandId) score += 0.15
      if (row.barcodeSuffix && (
        (p.barcode && p.barcode.endsWith(row.barcodeSuffix)) ||
        p.sku.endsWith(row.barcodeSuffix) ||
        p.name.includes(row.barcodeSuffix)
      )) {
        score += 0.3
      }
      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        score: Math.min(0.96, Math.round(score * 1000) / 1000),
      }
    })
    .filter((c) => c.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  if (scored.length === 0) {
    warnings.push({
      code: 'unmatched',
      message: 'Товар не знайдено в каталозі (можна створити як чернетку або зіставити вручну)',
      severity: 'info',
    })
    return {
      status: 'unmatched',
      confidence: 0,
      matchedProductId: null,
      matchedBrandId,
      matchedProductIds: [],
      candidates: [],
      warnings,
      approved: false,
    }
  }

  const best = scored[0]
  const second = scored[1]
  const isAmbiguous = second && best.score - second.score < 0.08 && best.score < 0.92

  if (isAmbiguous) {
    warnings.push({
      code: 'ambiguous_match',
      message: `Знайдено кілька схожих товарів (${scored.length}) — оберіть точний`,
      severity: 'blocking',
    })
    return {
      status: 'ambiguous',
      confidence: best.score,
      matchedProductId: best.productId,
      matchedBrandId,
      matchedProductIds: scored.map((s) => s.productId),
      candidates: scored,
      warnings,
      approved: false,
    }
  }

  return {
    status: 'fuzzy',
    confidence: best.score,
    matchedProductId: best.productId,
    matchedBrandId,
    matchedProductIds: [best.productId],
    candidates: scored,
    warnings,
    approved: best.score >= 0.92 && !hasBlockingWarning(warnings),
  }
}

export function matchPromoRule(
  rule: ParsedPromoRule,
  index: CatalogIndex
): MatchOutcome {
  const resolveBrandId = buildBrandLookup(index.brands, index.aliases)
  const warnings: ImportWarning[] = [...rule.warnings]

  const normInclude = normalizeText(rule.includeText)
  const wholeBrandId = resolveBrandId(rule.includeText)
  const words = cleanSpaces(rule.includeText).split(/\s+/).filter(Boolean)

  // Case 1: Whole-brand rule (e.g., "ФАРМІНА", "ПЕТІМПЕКС") with no extra product qualifiers
  if (wholeBrandId && words.length <= 2 && rule.excludeTerms.length === 0 && !rule.barcodeSuffix) {
    const brandProducts = index.products.filter((p) => p.brand_id === wholeBrandId)
    if (brandProducts.length === 0) {
      warnings.push({
        code: 'unmatched',
        message: 'Бренд розпізнано, але товарів цього бренду ще немає в каталозі',
        severity: 'warning',
      })
    }
    return {
      status: brandProducts.length > 0 ? 'alias' : 'unmatched',
      confidence: brandProducts.length > 0 ? 0.95 : 0.6,
      matchedProductId: null,
      matchedBrandId: wholeBrandId,
      matchedProductIds: brandProducts.map((p) => p.id),
      candidates: [],
      warnings,
      approved: brandProducts.length > 0 && !hasBlockingWarning(warnings),
    }
  }

  // Case 2: Learned product alias for exact rule line
  const alias = index.aliases.find(
    (a) => a.entity_type === 'product' && a.product_id && normalizeText(a.raw_text) === normInclude
  )
  if (alias?.product_id) {
    const target = index.products.find((p) => p.id === alias.product_id)
    if (target) {
      return {
        status: 'alias',
        confidence: 0.98,
        matchedProductId: target.id,
        matchedBrandId: target.brand_id,
        matchedProductIds: [target.id],
        candidates: [{ productId: target.id, name: target.name, sku: target.sku, barcode: target.barcode, score: 0.98 }],
        warnings,
        approved: !hasBlockingWarning(warnings),
      }
    }
  }

  // Case 3: Brand + qualifiers / exclusions (e.g. "ВІСКАС пауч (окрім ...)" or "Віскас ваг")
  const hintBrandId = resolveBrandId(rule.brandHint)
  if (hintBrandId && rule.excludeTerms.length > 0) {
    const matching = index.products.filter((p) => {
      if (p.brand_id !== hintBrandId) return false
      const hay = `${p.name} ${p.sku} ${p.barcode ?? ''} ${p.external_group ?? ''}`
      const extraTerms = rule.includeTerms.slice(1) // drop brand word
      if (extraTerms.length > 0 && !extraTerms.every((t) => productMatchesAllTokens(hay, t))) {
        return false
      }
      if (rule.excludeTerms.some((ex) => productMatchesAllTokens(hay, ex))) {
        return false
      }
      return true
    })

    if (matching.length === 0) {
      warnings.push({
        code: 'unmatched',
        message: 'Жоден товар бренду не підійшов під умову з виключеннями «окрім ...»',
        severity: 'warning',
      })
    }

    return {
      status: matching.length > 0 ? 'fuzzy' : 'unmatched',
      confidence: matching.length > 0 ? 0.85 : 0.4,
      matchedProductId: null,
      matchedBrandId: hintBrandId,
      matchedProductIds: matching.map((p) => p.id),
      candidates: matching.slice(0, 5).map((p) => ({
        productId: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        score: 0.85,
      })),
      warnings,
      approved: false, // Exclusions should always be double-checked by user!
    }
  }

  // Case 4: Specific item matching (barcode suffix + token overlap)
  const queryTokens = tokenize(rule.includeText.replace(/\s+\d{4,5}$/, ''))
  const scored = index.products
    .map((p) => {
      const hay = `${p.name} ${p.sku} ${p.barcode ?? ''}`
      const pNorm = normalizeText(hay)
      const pTokens = new Set(tokenize(hay))
      let score = tokenOverlapScore(queryTokens, pTokens, pNorm) * 0.72

      if (hintBrandId && p.brand_id === hintBrandId) score += 0.12
      if (
        rule.barcodeSuffix &&
        ((p.barcode && p.barcode.endsWith(rule.barcodeSuffix)) ||
          p.sku.endsWith(rule.barcodeSuffix) ||
          p.name.includes(rule.barcodeSuffix))
      ) {
        score += 0.3
      }
      if (rule.excludeTerms.some((ex) => productMatchesAllTokens(hay, ex))) {
        score = 0
      }

      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        score: Math.min(0.96, Math.round(score * 1000) / 1000),
      }
    })
    .filter((c) => c.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  if (scored.length === 0) {
    warnings.push({
      code: 'unmatched',
      message: 'Не знайдено відповідних товарів — зіставте вручну або пропустіть рядок',
      severity: 'blocking',
    })
    return {
      status: 'unmatched',
      confidence: 0,
      matchedProductId: null,
      matchedBrandId: hintBrandId,
      matchedProductIds: [],
      candidates: [],
      warnings,
      approved: false,
    }
  }

  // Brand subgroup match (e.g. "Віскас ваг") without barcode suffix
  if (hintBrandId && !rule.barcodeSuffix && words.length <= 3) {
    const subgroup = index.products.filter((p) => {
      if (p.brand_id !== hintBrandId) return false
      const hay = `${p.name} ${p.sku} ${p.external_group ?? ''}`
      return rule.includeTerms.slice(1).every((t) => productMatchesAllTokens(hay, t))
    })
    if (subgroup.length > 1) {
      return {
        status: 'fuzzy',
        confidence: 0.82,
        matchedProductId: null,
        matchedBrandId: hintBrandId,
        matchedProductIds: subgroup.map((p) => p.id),
        candidates: scored,
        warnings,
        approved: false,
      }
    }
  }

  const best = scored[0]
  const second = scored[1]
  const isAmbiguous = second && best.score - second.score < 0.08 && best.score < 0.92
  if (isAmbiguous) {
    warnings.push({
      code: 'ambiguous_match',
      message: `Кілька схожих позицій (${scored.length}) — уточніть товар`,
      severity: 'blocking',
    })
  }

  return {
    status: isAmbiguous ? 'ambiguous' : 'fuzzy',
    confidence: best.score,
    matchedProductId: best.productId,
    matchedBrandId: hintBrandId,
    matchedProductIds: isAmbiguous ? scored.map((c) => c.productId) : [best.productId],
    candidates: scored,
    warnings,
    approved: !isAmbiguous && best.score >= 0.92 && !hasBlockingWarning(warnings),
  }
}
