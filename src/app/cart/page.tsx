import { createClient } from '@/lib/supabase/server'
import { getActiveProducts } from '@/lib/queries/products'
import { getUserPersonalizedPromoCodes } from '@/lib/queries/profile'
import { CartClient } from '@/components/cart-client'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Кошик',
}

export default async function CartPage() {
  const [{ products: saleProducts }, supabase] = await Promise.all([
    getActiveProducts({ onSale: true, limit: 4 }),
    createClient(),
  ])
  const { data: { user } } = await supabase.auth.getUser()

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

    const enabled = profile?.personal_promo_enabled !== false
    const tags = (profile?.promo_tags as string[] | null) ?? []
    const codes = await getUserPersonalizedPromoCodes(user.id, enabled, tags)

    suggestedPromos = codes.slice(0, 3).map((c) => ({
      code: c.code,
      discount_type: c.discount_type,
      discount_value: c.discount_value,
      min_order_total: c.min_order_total,
      description: c.description,
      is_personalized: c.is_personalized,
    }))
  }

  return <CartClient recommended={recommended} suggestedPromos={suggestedPromos} />
}
