import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import { VIEWED_COOKIE, VIEWED_MAX, parseViewedIds } from '@/lib/viewed'

type ViewedProduct = {
  id: number
  name: string
  slug: string
  price: number
  currency: string
  images: string[]
}

type ViewedItem = {
  product: ViewedProduct
  viewed_at: string | null
}

type ViewedRow = {
  viewed_at: string
  product: ViewedProduct[]
}

async function fetchProductsByIds(ids: number[]): Promise<Map<number, ViewedProduct>> {
  const map = new Map<number, ViewedProduct>()
  if (ids.length === 0) return map

  const supabase = await createClient()
  const { data } = await supabase
    .from('products')
    .select('id, name, slug, price, currency, images')
    .in('id', ids)

  for (const product of (data as ViewedProduct[] | null) ?? []) {
    map.set(product.id, product)
  }
  return map
}

export async function getCurrentViewedProducts(limit = VIEWED_MAX) {
  const supabase = await createClient()
  const cookieStore = await cookies()
  const cookieIds = parseViewedIds(cookieStore.get(VIEWED_COOKIE)?.value)

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    const { data } = await supabase
      .from('product_views')
      .select('viewed_at, product:products(id, name, slug, price, currency, images)')
      .eq('user_id', user.id)
      .order('viewed_at', { ascending: false })
      .limit(limit)

    const items: ViewedItem[] = []
    const seen = new Set<number>()

    for (const row of (data as ViewedRow[] | null) ?? []) {
      const product = Array.isArray(row.product)
        ? row.product[0]
        : (row.product as unknown as ViewedProduct)
      if (!product || seen.has(product.id)) continue
      seen.add(product.id)
      items.push({ product, viewed_at: row.viewed_at })
    }

    const extra = cookieIds
      .filter((id) => !seen.has(id))
      .slice(0, Math.max(0, limit - items.length))

    if (extra.length > 0) {
      const map = await fetchProductsByIds(extra)
      for (const id of extra) {
        const product = map.get(id)
        if (product) items.push({ product, viewed_at: null })
      }
    }

    return items
  }

  const cookieItems = cookieIds.slice(0, limit)
  const map = await fetchProductsByIds(cookieItems)

  return cookieItems
    .filter((id) => map.has(id))
    .map((id) => ({ product: map.get(id)!, viewed_at: null }))
}