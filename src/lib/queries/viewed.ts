import { createClient } from '@/lib/supabase/server'

type ViewedRow = {
  viewed_at: string
  product: {
    id: number
    name: string
    slug: string
    price: number
    currency: string
    images: string[]
  }[]
}

export async function getCurrentViewedProducts(limit = 20) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('product_views')
    .select(
      'viewed_at, product:products(id, name, slug, price, currency, images)'
    )
    .eq('user_id', user.id)
    .order('viewed_at', { ascending: false })
    .limit(limit)

  return (
    (data as ViewedRow[] | null)?.map((row) => {
      const product = Array.isArray(row.product)
        ? row.product[0]
        : (row.product as unknown as ViewedRow['product'][number])
      return { viewed_at: row.viewed_at, product }
    }) ?? []
  )
}