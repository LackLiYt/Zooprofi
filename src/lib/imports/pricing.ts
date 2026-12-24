import type { ConflictMode, RoundingMode } from './types'

export interface ApplicablePromo {
  promotionId: number
  discountPercent: number
  targetType: 'product' | 'query_pattern' | 'category' | 'brand'
  priority: number
}

const SPECIFICITY: Record<ApplicablePromo['targetType'], number> = {
  product: 4,
  query_pattern: 3,
  category: 2,
  brand: 1,
}

export function roundPromoPrice(raw: number, roundingMode: RoundingMode): number {
  const clamped = Math.max(0.01, raw)
  if (roundingMode === 'exact') {
    return Math.round(clamped * 100) / 100
  }
  if (roundingMode === 'half_uah') {
    return Math.round(clamped * 2) / 2
  }
  return Math.round(clamped)
}

/**
 * Pure, deterministic effective-price calculator.
 * ALWAYS calculates from basePrice so repeated runs can never double-discount.
 */
export function calculateEffectivePrice(
  basePrice: number,
  promos: ApplicablePromo[],
  options: { conflictMode?: ConflictMode; roundingMode?: RoundingMode } = {}
): {
  price: number
  compareAtPrice: number | null
  winner: ApplicablePromo | null
  discountPercent: number | null
  hasConflict: boolean
} {
  const conflictMode = options.conflictMode ?? 'highest_discount'
  const roundingMode = options.roundingMode ?? 'integer'

  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    return {
      price: Math.max(0, basePrice || 0),
      compareAtPrice: null,
      winner: null,
      discountPercent: null,
      hasConflict: false,
    }
  }

  const valid = promos.filter((p) => p.discountPercent > 0 && p.discountPercent <= 95)
  if (valid.length === 0) {
    return {
      price: basePrice,
      compareAtPrice: null,
      winner: null,
      discountPercent: null,
      hasConflict: false,
    }
  }

  const sorted = [...valid].sort((a, b) => {
    if (conflictMode === 'specific_priority') {
      const specDiff = SPECIFICITY[b.targetType] - SPECIFICITY[a.targetType]
      if (specDiff !== 0) return specDiff
      const prioDiff = b.priority - a.priority
      if (prioDiff !== 0) return prioDiff
    }
    const pctDiff = b.discountPercent - a.discountPercent
    if (pctDiff !== 0) return pctDiff
    const prioDiff = b.priority - a.priority
    if (prioDiff !== 0) return prioDiff
    return b.promotionId - a.promotionId
  })

  const winner = sorted[0]
  const rawPrice = basePrice * (1 - winner.discountPercent / 100)
  const price = Math.max(0.01, roundPromoPrice(rawPrice, roundingMode))
  const uniquePcts = new Set(valid.map((p) => p.discountPercent))

  return {
    price,
    compareAtPrice: price < basePrice ? basePrice : null,
    winner,
    discountPercent: winner.discountPercent,
    hasConflict: valid.length > 1 && uniquePcts.size > 1,
  }
}

export function isPriceJumpHigh(
  oldPrice: number | null | undefined,
  newPrice: number | null | undefined,
  thresholdRatio = 0.3
): boolean {
  if (!oldPrice || !newPrice || oldPrice <= 0 || newPrice <= 0) return false
  return Math.abs(newPrice - oldPrice) / oldPrice >= thresholdRatio
}
