import { createClient } from '@/lib/supabase/server'

export type RepeatCartItem = {
  productId: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  sku?: string
  image: string | null
  qty: number
  maxQty: number
}

export type AccountOrder = {
  id: string
  status: string
  total: number
  currency: string
  payment_status: string
  created_at: string
  deliveryMethod: string | null
  itemsCount: number
  itemNames: string[]
  repeatItems: RepeatCartItem[]
}

interface OrderItemRow {
  product_id: number | null
  product_sku: string
  product_name?: string | null
  qty: number
}

interface ProductLookup {
  id: number
  slug: string
  name: string
  price: number
  compare_at_price: number | null
  images: string[] | null
  stock_qty: number
  is_active: boolean
  sku: string
}

export async function getCurrentOrders(limit?: number): Promise<AccountOrder[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  let query = supabase
    .from('orders')
    .select(
      'id, status, total, currency, payment_status, created_at, shipping_address, items:order_items(product_id, product_sku, product_name, qty)'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (limit) query = query.limit(limit)

  const { data } = await query
  if (!data) return []

  const allItems = data.flatMap((o) => (o.items ?? []) as OrderItemRow[])
  const productIds = Array.from(
    new Set(allItems.map((i) => i.product_id).filter((id): id is number => typeof id === 'number'))
  )
  const skus = Array.from(new Set(allItems.map((i) => i.product_sku).filter(Boolean)))

  const productsById = new Map<number, ProductLookup>()
  const productsBySku = new Map<string, ProductLookup>()

  if (productIds.length > 0) {
    const { data: products } = await supabase
      .from('products')
      .select('id, slug, name, price, compare_at_price, images, stock_qty, is_active, sku')
      .in('id', productIds)
    for (const p of (products ?? []) as ProductLookup[]) {
      productsById.set(p.id, p)
      productsBySku.set(p.sku, p)
    }
  }

  const missingSkus = skus.filter((s) => !productsBySku.has(s))
  if (missingSkus.length > 0) {
    const { data: products } = await supabase
      .from('products')
      .select('id, slug, name, price, compare_at_price, images, stock_qty, is_active, sku')
      .in('sku', missingSkus)
    for (const p of (products ?? []) as ProductLookup[]) {
      productsById.set(p.id, p)
      productsBySku.set(p.sku, p)
    }
  }

  return data.map((o) => {
    const items = (o.items ?? []) as OrderItemRow[]
    const addr = o.shipping_address as Record<string, string> | null
    const repeatItems: RepeatCartItem[] = []
    const itemNames: string[] = []
    let itemsCount = 0

    for (const it of items) {
      const p =
        (it.product_id != null ? productsById.get(it.product_id) : undefined) ??
        productsBySku.get(it.product_sku)
      itemsCount += it.qty
      itemNames.push(p?.name ?? it.product_name ?? it.product_sku)
      if (p && p.is_active && p.stock_qty > 0) {
        repeatItems.push({
          productId: p.id,
          slug: p.slug,
          name: p.name,
          price: Number(p.price),
          compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
          sku: p.sku,
          image: Array.isArray(p.images) ? (p.images[0] ?? null) : null,
          qty: Math.max(1, Math.min(it.qty, p.stock_qty)),
          maxQty: p.stock_qty,
        })
      }
    }

    return {
      id: o.id,
      status: o.status,
      total: o.total,
      currency: o.currency,
      payment_status: o.payment_status,
      created_at: o.created_at,
      deliveryMethod: addr?.delivery_method ?? null,
      itemsCount,
      itemNames,
      repeatItems,
    }
  })
}
