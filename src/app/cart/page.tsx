import { createClient } from '@/lib/supabase/server'
import { getActiveProducts } from '@/lib/queries/products'
import { isPromoEligibleForUser } from '@/lib/cart/utils'
import { CartClient } from '@/components/cart-client'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Кошик',
}

export default async function CartPage() {
  const supabase = await createClient()
  const [{ products: saleProducts }, { data: { user } }] = await Promise.all([
    getActiveProducts({ onSale: true, limit: 4 }),
    supabase.auth.getUser(),
  ])

  let recommended = saleProducts
  if (recommended.length < 4) {
    const { products: latest } = await getActiveProducts({ limit: 4 })
    const existingIds = new Set(recommended.map((p) => p.id))
    recommended = [
      ...recommended,
      ...latest.filter((p) => !existingIds.has(p.id)),
    ].slice(0, 4)
  }

  let suggestedPromos: Array<{
    code: string
    discount_type: string
    discount_value: number
    min_order_total: number | null
    description: string | null
    is_personalized: boolean
  }> = []

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('personal_promo_enabled, promo_tags')
      .eq('id', user.id)
      .maybeSingle()

    if (profile?.personal_promo_enabled !== false) {
      const { data: codes } = await supabase
        .from('promo_codes')
        .select(
          'code, discount_type, discount_value, min_order_total, description, is_personalized, target_user_id, target_tag, expires_at'
        )
        .eq('is_active', true)
        .eq('is_personalized', true)
        .order('created_at', { ascending: false })
        .limit(10)

      suggestedPromos = (codes ?? [])
        .filter((c) => !c.expires_at || new Date(c.expires_at).getTime() > Date.now())
        .filter(
          (c) =>
            isPromoEligibleForUser(c, {
              id: user.id,
              personal_promo_enabled: profile?.personal_promo_enabled ?? true,
              promo_tags: (profile?.promo_tags as string[] | null) ?? [],
            }).ok
        )
        .slice(0, 3)
        .map((c) => ({
          code: c.code,
          discount_type: c.discount_type,
          discount_value: Number(c.discount_value),
          min_order_total: c.min_order_total != null ? Number(c.min_order_total) : null,
          description: c.description,
          is_personalized: Boolean(c.is_personalized),
        }))
    }
  }

  return <CartClient recommended={recommended} suggestedPromos={suggestedPromos} />
}
