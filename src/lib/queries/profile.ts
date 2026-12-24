import { createClient } from '@/lib/supabase/server'

export async function getCurrentProfile() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from('profiles')
    .select(
      'id, full_name, first_name, last_name, middle_name, birth_date, phone, role, progress, pet_tier, telegram_user_id, telegram_username, phone_verified_at, phone_verified_via, telegram_notifications_enabled, telegram_promo_opt_in, telegram_staff_alerts, personal_promo_enabled, promo_tags'
    )
    .eq('id', user.id)
    .single()

  return data
}

export interface PersonalizedPromoCode {
  id: number
  code: string
  discount_type: string
  discount_value: number
  min_order_total: number | null
  expires_at: string | null
  description: string | null
  target_user_id: string | null
  target_tag: string | null
  is_personalized: boolean
}

export async function getUserPersonalizedPromoCodes(
  userId: string,
  personalPromoEnabled: boolean,
  promoTags: string[]
): Promise<PersonalizedPromoCode[]> {
  if (!personalPromoEnabled) return []

  const supabase = await createClient()
  const [{ data: codes }, { data: usages }] = await Promise.all([
    supabase
      .from('promo_codes')
      .select(
        'id, code, discount_type, discount_value, min_order_total, expires_at, description, target_user_id, target_tag, is_personalized, max_uses, used_count'
      )
      .eq('is_active', true)
      .eq('is_personalized', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('promo_code_usages')
      .select('promo_code_id')
      .eq('user_id', userId),
  ])

  const usedIds = new Set((usages ?? []).map((u) => u.promo_code_id))
  const tagSet = new Set(promoTags)

  return (codes ?? [])
    .filter((c) => !c.expires_at || new Date(c.expires_at).getTime() > Date.now())
    .filter((c) => c.max_uses == null || c.used_count < c.max_uses)
    .filter((c) => !usedIds.has(c.id))
    .filter((c) => {
      if (c.target_user_id && c.target_user_id !== userId) return false
      if (c.target_tag && !tagSet.has(c.target_tag)) return false
      return true
    })
    .map((c) => ({
      id: c.id,
      code: c.code,
      discount_type: c.discount_type,
      discount_value: Number(c.discount_value),
      min_order_total: c.min_order_total != null ? Number(c.min_order_total) : null,
      expires_at: c.expires_at,
      description: c.description,
      target_user_id: c.target_user_id,
      target_tag: c.target_tag,
      is_personalized: Boolean(c.is_personalized),
    }))
}

export interface AccountSidebarStats {
  ordersCount: number
  petsCount: number
  wishlistCount: number
}

export async function getAccountSidebarStats(userId: string): Promise<AccountSidebarStats> {
  const supabase = await createClient()
  const [ordersRes, petsRes, wishlistRes] = await Promise.all([
    supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    supabase
      .from('pets')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    supabase
      .from('wishlist_items')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
  ])

  return {
    ordersCount: ordersRes.count ?? 0,
    petsCount: petsRes.count ?? 0,
    wishlistCount: wishlistRes.count ?? 0,
  }
}

export interface LastDeliverySummary {
  orderId: string
  createdAt: string
  recipientName: string | null
  phone: string | null
  deliveryMethod: string | null
  addressLine: string | null
}

export async function getLastDelivery(userId: string): Promise<LastDeliverySummary | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('orders')
    .select('id, created_at, customer_name, customer_phone, shipping_address')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!data) return null

  const addr = (data.shipping_address as Record<string, string> | null) ?? null
  let addressLine: string | null = null
  if (addr?.delivery_method === 'pickup') {
    addressLine = addr.store ? `Самовивіз: ${addr.store}` : 'Самовивіз із магазину'
  } else if (addr?.delivery_method === 'nova_poshta') {
    const branch = addr.np_branch ? `, ${addr.np_branch}` : ''
    addressLine = `Нова Пошта: ${addr.city ?? ''}${branch}`.trim()
  } else if (addr) {
    const parts = [addr.city, addr.address, addr.post_code].filter(Boolean)
    addressLine = parts.length > 0 ? parts.join(', ') : null
  }

  return {
    orderId: data.id,
    createdAt: data.created_at,
    recipientName: addr?.full_name?.trim() || data.customer_name || null,
    phone: addr?.phone?.trim() || data.customer_phone || null,
    deliveryMethod: addr?.delivery_method ?? null,
    addressLine,
  }
}
