import { NextResponse } from 'next/server'
import { createPublicClient } from '@/lib/supabase/server'

interface ValidateItemInput {
  productId: number
  qty: number
}

export async function POST(request: Request) {
  let body: { items?: ValidateItemInput[] }
  try {
    body = (await request.json()) as { items?: ValidateItemInput[] }
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 100) : []
  if (rawItems.length === 0) {
    return NextResponse.json({ items: [] })
  }

  const ids = Array.from(
    new Set(rawItems.map((i) => Number(i.productId)).filter((n) => Number.isInteger(n) && n > 0))
  )

  if (ids.length === 0) {
    return NextResponse.json({ items: [] })
  }

  const supabase = createPublicClient()
  const { data: products, error } = await supabase
    .from('products')
    .select('id, sku, slug, name, price, compare_at_price, stock_qty, is_active, images')
    .in('id', ids)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const byId = new Map((products ?? []).map((p) => [p.id, p]))

  const validated = rawItems.map((raw) => {
    const p = byId.get(Number(raw.productId))
    if (!p || !p.is_active) {
      return {
        productId: raw.productId,
        available: false,
        issue: 'unavailable' as const,
        stockQty: 0,
      }
    }

    const stockQty = Math.max(0, Number(p.stock_qty ?? 0))
    const image = Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : null
    return {
      productId: p.id,
      available: stockQty > 0,
      issue:
        stockQty === 0
          ? ('out_of_stock' as const)
          : raw.qty > stockQty
            ? ('qty_adjusted' as const)
            : null,
      sku: p.sku,
      slug: p.slug,
      name: p.name,
      price: Number(p.price),
      compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
      stockQty,
      image,
    }
  })

  return NextResponse.json({ items: validated })
}
