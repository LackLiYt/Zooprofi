import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

interface SyncCartItemInput {
  productId: number
  qty: number
}

function normalizeItems(raw: unknown): SyncCartItemInput[] {
  if (!Array.isArray(raw)) return []
  const byId = new Map<number, number>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const pid = Number((entry as { productId?: unknown }).productId)
    const qty = Math.floor(Number((entry as { qty?: unknown }).qty))
    if (!Number.isInteger(pid) || pid <= 0) continue
    if (!Number.isInteger(qty) || qty <= 0) continue
    byId.set(pid, Math.min(999, (byId.get(pid) ?? 0) + qty))
  }
  return Array.from(byId.entries())
    .slice(0, 100)
    .map(([productId, qty]) => ({ productId, qty }))
}

async function getOrCreateCartId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<string | null> {
  const { data: existing } = await supabase
    .from('carts')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (existing?.id) return existing.id

  const { data: inserted, error } = await supabase
    .from('carts')
    .insert({ user_id: userId })
    .select('id')
    .single()

  if (!error && inserted?.id) return inserted.id

  // Handle concurrent insert race via unique idx_carts_user_unique
  const { data: refetched } = await supabase
    .from('carts')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  return refetched?.id ?? null
}

async function hydrateCartItems(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cartId: string
) {
  const { data } = await supabase
    .from('cart_items')
    .select(
      'product_id, qty, product:products(id, slug, name, price, compare_at_price, sku, images, stock_qty, is_active)'
    )
    .eq('cart_id', cartId)

  const items: Array<{
    productId: number
    slug: string
    name: string
    price: number
    compareAtPrice: number | null
    sku: string
    image: string | null
    qty: number
    maxQty: number
  }> = []

  for (const row of data ?? []) {
    const rawProd = Array.isArray(row.product) ? row.product[0] : row.product
    const p = rawProd as {
      id: number
      slug: string
      name: string
      price: number
      compare_at_price: number | null
      sku: string
      images: string[] | null
      stock_qty: number
      is_active: boolean
    } | null
    if (!p || !p.is_active || p.stock_qty <= 0) continue
    items.push({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      price: Number(p.price),
      compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
      sku: p.sku,
      image: Array.isArray(p.images) ? (p.images[0] ?? null) : null,
      qty: Math.max(1, Math.min(Number(row.qty), p.stock_qty)),
      maxQty: p.stock_qty,
    })
  }

  return items
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ authenticated: false, items: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const { data: cart } = await supabase
    .from('carts')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!cart?.id) {
    return NextResponse.json({ authenticated: true, items: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const items = await hydrateCartItems(supabase, cart.id)
  return NextResponse.json({ authenticated: true, items }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`sync-cart:${user.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  let body: { items?: unknown; mode?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const cartId = await getOrCreateCartId(supabase, user.id)
  if (!cartId) {
    return NextResponse.json({ error: 'Unable to initialize cart' }, { status: 500 })
  }

  const incoming = normalizeItems(body.items)
  const mode = body.mode === 'merge' ? 'merge' : 'replace'

  const productIds = incoming.map((i) => i.productId)
  const maxByProduct = new Map<number, number>()
  if (productIds.length > 0) {
    const { data: products } = await supabase
      .from('products')
      .select('id, stock_qty')
      .eq('is_active', true)
      .gt('stock_qty', 0)
      .in('id', productIds)
    for (const p of products ?? []) {
      maxByProduct.set(Number(p.id), Number(p.stock_qty))
    }
  }

  const validIncoming = incoming
    .filter((i) => maxByProduct.has(i.productId))
    .map((i) => ({
      productId: i.productId,
      qty: Math.max(1, Math.min(i.qty, maxByProduct.get(i.productId)!)),
    }))

  if (mode === 'replace') {
    const { data: currentRows } = await supabase
      .from('cart_items')
      .select('product_id')
      .eq('cart_id', cartId)
    const validSet = new Set(validIncoming.map((i) => i.productId))
    const toDelete = (currentRows ?? [])
      .map((r) => Number(r.product_id))
      .filter((pid) => !validSet.has(pid))
    if (toDelete.length > 0) {
      await supabase
        .from('cart_items')
        .delete()
        .eq('cart_id', cartId)
        .in('product_id', toDelete)
    }
  }

  if (validIncoming.length > 0) {
    let existingQty = new Map<number, number>()
    if (mode === 'merge') {
      const { data: existingRows } = await supabase
        .from('cart_items')
        .select('product_id, qty')
        .eq('cart_id', cartId)
        .in('product_id', validIncoming.map((i) => i.productId))
      existingQty = new Map(
        (existingRows ?? []).map((r) => [Number(r.product_id), Number(r.qty)])
      )
    }

    const upsertRows = validIncoming.map((i) => {
      const max = maxByProduct.get(i.productId)!
      const nextQty =
        mode === 'merge' ? Math.max(existingQty.get(i.productId) ?? 0, i.qty) : i.qty
      return {
        cart_id: cartId,
        product_id: i.productId,
        qty: Math.min(nextQty, max),
      }
    })

    await supabase.from('cart_items').upsert(upsertRows, {
      onConflict: 'cart_id,product_id',
    })
  }

  const items = await hydrateCartItems(supabase, cartId)
  return NextResponse.json({ items })
}
