import { createClient } from '@/lib/supabase/server'

export type RepeatCartItem = {
  productId: number
  slug: string
  name: string
  price: number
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
  product_sku: string
  qty: number
}

export async function getCurrentOrders(limit?: number): Promise<AccountOrder[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  let query = supabase
    .from('orders')
    .select(
      'id, status, total, currency, payment_status, created_at, shipping_address, items:order_items(product_sku, qty)'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (limit) query = query.limit(limit)

  const { data } = await query
  if (!data) return []

  const skus = Array.from(
    new Set(
      data.flatMap((o) =>
        ((o.items ?? []) as OrderItemRow[]).map((i) => i.product_sku)
      )
    )
  )

  const productsBySku = new Map<
    string,
    { id: number; slug: string; name: string; price: number; images: string[]; stock_qty: number; is_active: boolean; sku: string }
  >()
  if (skus.length > 0) {
    const { data: products } = await supabase
      .from('products')
      .select('id, slug, name, price, images, stock_qty, is_active, sku')
      .in('sku', skus)
    for (const p of products ?? []) productsBySku.set(p.sku, p)
  }

  return data.map((o) => {
    const items = (o.items ?? []) as OrderItemRow[]
    const addr = o.shipping_address as Record<string, string> | null
    const repeatItems: RepeatCartItem[] = []
    const itemNames: string[] = []
    let itemsCount = 0

    for (const it of items) {
      const p = productsBySku.get(it.product_sku)
      itemsCount += it.qty
      itemNames.push(p?.name ?? it.product_sku)
      if (p && p.is_active && p.stock_qty > 0) {
        repeatItems.push({
          productId: p.id,
          slug: p.slug,
          name: p.name,
          price: p.price,
          image: p.images?.[0] ?? null,
          qty: it.qty,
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