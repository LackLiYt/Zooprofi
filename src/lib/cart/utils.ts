export const FREE_SHIPPING_THRESHOLD = 1500

export interface CartPricingItem {
  price: number
  compareAtPrice?: number | null
  qty: number
}

export interface PromoDiscountInput {
  discount_type: string
  discount_value: number
  min_order_total?: number | null
}

export function pluralizeProducts(n: number): string {
  const abs = Math.abs(n)
  const mod10 = abs % 10
  const mod100 = abs % 100
  if (mod10 === 1 && mod100 !== 11) return 'товар'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'товари'
  return 'товарів'
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calculatePromoDiscount(
  promo: PromoDiscountInput,
  subtotal: number
): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0
  if (promo.min_order_total != null && subtotal < Number(promo.min_order_total)) {
    return 0
  }

  const rawValue = Number(promo.discount_value ?? 0)
  if (!Number.isFinite(rawValue) || rawValue <= 0) return 0

  const rawDiscount =
    promo.discount_type === 'percent'
      ? (subtotal * Math.min(100, rawValue)) / 100
      : rawValue

  return roundMoney(Math.min(subtotal, rawDiscount))
}

export function calculateCartTotals(
  items: CartPricingItem[],
  promoDiscount = 0
): {
  totalItems: number
  subtotal: number
  originalSubtotal: number
  saleSavings: number
  promoSavings: number
  total: number
  remainingForFreeShipping: number
  freeShippingProgress: number
  qualifiesForFreeShipping: boolean
} {
  let totalItems = 0
  let subtotal = 0
  let originalSubtotal = 0

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.qty))
    totalItems += qty
    subtotal += item.price * qty
    const compare =
      item.compareAtPrice && item.compareAtPrice > item.price
        ? item.compareAtPrice
        : item.price
    originalSubtotal += compare * qty
  }

  subtotal = roundMoney(subtotal)
  originalSubtotal = roundMoney(originalSubtotal)
  const saleSavings = roundMoney(Math.max(0, originalSubtotal - subtotal))
  const promoSavings = roundMoney(Math.max(0, Math.min(subtotal, promoDiscount)))
  const total = roundMoney(Math.max(0, subtotal - promoSavings))

  const remainingForFreeShipping = roundMoney(Math.max(0, FREE_SHIPPING_THRESHOLD - total))
  const freeShippingProgress = Math.min(
    100,
    Math.round((total / FREE_SHIPPING_THRESHOLD) * 100)
  )

  return {
    totalItems,
    subtotal,
    originalSubtotal,
    saleSavings,
    promoSavings,
    total,
    remainingForFreeShipping,
    freeShippingProgress,
    qualifiesForFreeShipping: total >= FREE_SHIPPING_THRESHOLD && totalItems > 0,
  }
}

export function isPromoEligibleForUser(
  promo: {
    is_personalized?: boolean | null
    target_user_id?: string | null
    target_tag?: string | null
  },
  profile: {
    id: string
    personal_promo_enabled?: boolean | null
    promo_tags?: string[] | null
  } | null
): { ok: true } | { ok: false; reason: string } {
  const isPersonal =
    Boolean(promo.is_personalized) ||
    Boolean(promo.target_user_id) ||
    Boolean(promo.target_tag)

  if (!isPersonal) return { ok: true }

  if (!profile) {
    return {
      ok: false,
      reason: 'Увійдіть в акаунт, щоб застосувати персональний промокод.',
    }
  }

  if (profile.personal_promo_enabled === false) {
    return {
      ok: false,
      reason: 'Персоналізовані акції вимкнені у налаштуваннях вашого акаунта.',
    }
  }

  if (promo.target_user_id && promo.target_user_id !== profile.id) {
    return {
      ok: false,
      reason: 'Цей промокод призначений іншому користувачу.',
    }
  }

  if (promo.target_tag) {
    const tags = profile.promo_tags ?? []
    if (!tags.includes(promo.target_tag)) {
      return {
        ok: false,
        reason: 'Цей промокод недоступний для вашого профілю.',
      }
    }
  }

  return { ok: true }
}
