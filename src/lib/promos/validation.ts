import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '../format'
import { calculatePromoDiscount, isPromoEligibleForUser } from '../cart/utils'

export interface PromoRecord {
  id: number
  code: string
  discount_type: string
  discount_value: number
  min_order_total: number | null
  max_uses: number | null
  used_count: number
  expires_at: string | null
  is_active: boolean
  is_personalized: boolean
  target_user_id: string | null
  target_tag: string | null
  description: string | null
}

export type PromoEvalResult =
  | {
      ok: true
      promo: PromoRecord
      discountAmount: number
      finalTotal: number
    }
  | {
      ok: false
      error: string
      status: number
    }

const GENERIC_INVALID_PROMO = 'Промокод недійсний або недоступний для вашого акаунта.'

export async function evaluatePromoCode(
  admin: SupabaseClient,
  params: {
    code: string
    userId: string | null
    subtotal: number
  }
): Promise<PromoEvalResult> {
  const normalizedCode = params.code.trim().toUpperCase()
  if (!normalizedCode || normalizedCode.length > 40 || !/^[A-Z0-9_-]+$/.test(normalizedCode)) {
    return { ok: false, error: GENERIC_INVALID_PROMO, status: 400 }
  }

  // Exact match avoids ILIKE wildcard (% / _) enumeration
  const { data: rawPromo } = await admin
    .from('promo_codes')
    .select(
      'id, code, discount_type, discount_value, min_order_total, max_uses, used_count, expires_at, is_active, is_personalized, target_user_id, target_tag, description'
    )
    .eq('code', normalizedCode)
    .maybeSingle()

  const promo = rawPromo as PromoRecord | null
  if (!promo || !promo.is_active) {
    return { ok: false, error: GENERIC_INVALID_PROMO, status: 400 }
  }

  // Check personalized user eligibility BEFORE revealing expiry/limit details
  type PromoUserProfile = { id: string; personal_promo_enabled: boolean; promo_tags: string[] }
  let profile: PromoUserProfile | null = null
  if (params.userId) {
    const { data } = await admin
      .from('profiles')
      .select('id, personal_promo_enabled, promo_tags')
      .eq('id', params.userId)
      .maybeSingle()
    profile = (data as PromoUserProfile | null) ?? null
  }

  const eligibility = isPromoEligibleForUser(promo, profile)
  if (!eligibility.ok) {
    // Return uniform 400 for targeted codes not owned by caller so codes cannot be enumerated
    const callerId = profile ? profile.id : null
    const isPersonalHidden =
      Boolean(promo.target_user_id || promo.target_tag) &&
      (!callerId || (promo.target_user_id != null && promo.target_user_id !== callerId))
    return {
      ok: false,
      error: isPersonalHidden ? GENERIC_INVALID_PROMO : eligibility.reason,
      status: 400,
    }
  }

  if (promo.expires_at && new Date(promo.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: 'Термін дії промокоду закінчився.', status: 400 }
  }

  if (promo.max_uses != null && promo.used_count >= promo.max_uses) {
    return { ok: false, error: 'Ліміт використань цього промокоду вичерпано.', status: 400 }
  }

  // Prevent reusing a personalized promo code twice by the same customer
  if (params.userId && (promo.is_personalized || promo.target_user_id || promo.target_tag)) {
    const { count } = await admin
      .from('promo_code_usages')
      .select('id', { count: 'exact', head: true })
      .eq('promo_code_id', promo.id)
      .eq('user_id', params.userId)

    if ((count ?? 0) > 0) {
      return { ok: false, error: 'Ви вже використали цей персональний промокод.', status: 400 }
    }
  }

  if (promo.min_order_total != null && params.subtotal < Number(promo.min_order_total)) {
    return {
      ok: false,
      error: `Мінімальна сума замовлення для цього промокоду — ${formatPrice(Number(promo.min_order_total))}.`,
      status: 400,
    }
  }

  const discountAmount = calculatePromoDiscount(promo, params.subtotal)
  const finalTotal = Math.max(0, Math.round((params.subtotal - discountAmount) * 100) / 100)

  return {
    ok: true,
    promo: {
      ...promo,
      discount_value: Number(promo.discount_value),
      min_order_total: promo.min_order_total != null ? Number(promo.min_order_total) : null,
    },
    discountAmount,
    finalTotal,
  }
}
