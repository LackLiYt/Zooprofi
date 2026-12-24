import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { evaluatePromoCode } from '@/lib/promos/validation'
import {
  dispatchPendingNotifications,
  enqueueAdminNewOrderNotifications,
} from '@/lib/notifications/dispatcher'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let payload: {
    items?: Array<{ productId: number; qty: number }>
    shipping_address?: Record<string, string>
    payment_provider?: string
    notes?: string
    promo_code?: string | null
  }
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const { items, shipping_address, payment_provider, notes, promo_code } = payload

  if (!items?.length || !shipping_address) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const uniqueProductIds = Array.from(new Set(items.map((i) => Number(i.productId))))
  if (uniqueProductIds.length !== items.length) {
    return NextResponse.json({ error: 'Duplicate product entries in order' }, { status: 400 })
  }

  for (const item of items) {
    if (!Number.isInteger(item.qty) || item.qty <= 0) {
      return NextResponse.json({ error: 'Invalid item quantity' }, { status: 400 })
    }
  }

  const { data: products } = await supabase
    .from('products')
    .select('id, sku, name, price, stock_qty')
    .in('id', uniqueProductIds)
    .eq('is_active', true)

  if (!products || products.length !== items.length) {
    return NextResponse.json({ error: 'Some products not found' }, { status: 400 })
  }

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)
    if (!product || product.stock_qty < item.qty) {
      return NextResponse.json(
        { error: `Недостатньо товару на складі: ${product?.name ?? item.productId}` },
        { status: 400 }
      )
    }
  }

  const subtotal =
    Math.round(
      items.reduce((sum, item) => {
        const product = products.find((p) => p.id === item.productId)!
        return sum + Number(product.price) * item.qty
      }, 0) * 100
    ) / 100

  const admin = createAdminClient()

  // Server-side promo validation & atomic claim
  let promoId: number | null = null
  let discountAmount = 0
  let total = subtotal

  if (promo_code && promo_code.trim()) {
    const evalRes = await evaluatePromoCode(admin, {
      code: promo_code,
      userId: user?.id ?? null,
      subtotal,
    })
    if (!evalRes.ok) {
      return NextResponse.json({ error: evalRes.error }, { status: evalRes.status })
    }

    const { data: claimed } = await admin.rpc('claim_promo_code_use', {
      p_promo_code_id: evalRes.promo.id,
    })
    if (!claimed) {
      return NextResponse.json(
        { error: 'Ліміт використань промокоду щойно вичерпано.' },
        { status: 409 }
      )
    }

    promoId = evalRes.promo.id
    discountAmount = evalRes.discountAmount
    total = evalRes.finalTotal
  }

  const refundPromoClaim = async () => {
    if (!promoId) return
    const { data: row } = await admin
      .from('promo_codes')
      .select('used_count')
      .eq('id', promoId)
      .maybeSingle()
    if (row && row.used_count > 0) {
      await admin
        .from('promo_codes')
        .update({ used_count: row.used_count - 1 })
        .eq('id', promoId)
    }
  }

  // Atomic stock decrement with clean rollback if any product runs out concurrently
  const decremented: Array<{ productId: number; qty: number }> = []
  const lowStockItems: Array<{ id: number; sku: string; name: string; stock_qty: number }> = []

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)!
    const { data: nextQty, error: stockErr } = await admin.rpc('decrement_product_stock_atomic', {
      p_product_id: item.productId,
      p_qty: item.qty,
    })

    if (stockErr || nextQty === null) {
      for (const prev of decremented) {
        const { data: cur } = await admin
          .from('products')
          .select('stock_qty')
          .eq('id', prev.productId)
          .maybeSingle()
        if (cur) {
          await admin
            .from('products')
            .update({ stock_qty: cur.stock_qty + prev.qty })
            .eq('id', prev.productId)
        }
      }
      await refundPromoClaim()
      return NextResponse.json(
        { error: `Недостатньо товару на складі: ${product.name}` },
        { status: 409 }
      )
    }

    decremented.push({ productId: item.productId, qty: item.qty })
    if (Number(nextQty) <= 5) {
      lowStockItems.push({
        id: product.id,
        sku: product.sku,
        name: product.name,
        stock_qty: Number(nextQty),
      })
    }
  }

  const restoreStockAndPromo = async () => {
    for (const prev of decremented) {
      const { data: cur } = await admin
        .from('products')
        .select('stock_qty')
        .eq('id', prev.productId)
        .maybeSingle()
      if (cur) {
        await admin
          .from('products')
          .update({ stock_qty: cur.stock_qty + prev.qty })
          .eq('id', prev.productId)
      }
    }
    await refundPromoClaim()
  }

  const isGuest = !user
  const guestToken = isGuest ? crypto.randomUUID() : null
  const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null

  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      user_id: user?.id ?? null,
      guest_token: guestToken,
      subtotal,
      discount_amount: discountAmount,
      total,
      promo_code_id: promoId,
      shipping_address,
      payment_provider,
      status: 'pending',
      payment_status: 'pending',
      notes: cleanNotes,
      customer_name: shipping_address.full_name || null,
      customer_email: shipping_address.email || null,
      customer_phone: shipping_address.phone || null,
    })
    .select('id')
    .single()

  if (error) {
    await restoreStockAndPromo()
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const orderItems = items.map((item) => {
    const product = products.find((p) => p.id === item.productId)!
    return {
      order_id: order.id,
      product_id: product.id,
      product_name: product.name,
      product_sku: product.sku,
      qty: item.qty,
      unit_price: product.price,
    }
  })

  const { error: itemsError } = await supabase.from('order_items').insert(orderItems)
  if (itemsError) {
    await admin.from('orders').delete().eq('id', order.id)
    await restoreStockAndPromo()
    return NextResponse.json({ error: itemsError.message }, { status: 500 })
  }

  if (promoId && user) {
    await admin.from('promo_code_usages').insert({
      promo_code_id: promoId,
      user_id: user.id,
      order_id: order.id,
      discount_amount: discountAmount,
    })
  }

  // Best-effort Telegram notifications (never fail checkout if Telegram is unconfigured or down)
  try {
    const itemsSummary = orderItems.map((i) => ({
      product_name: i.product_name,
      qty: i.qty,
      unit_price: Number(i.unit_price),
    }))

    await admin
      .from('notification_log')
      .update({
        payload: {
          new_status: 'pending',
          total,
          currency: 'UAH',
          items: itemsSummary,
          shipping_address,
        },
      })
      .eq('dedupe_key', `order_created:${order.id}`)
      .eq('status', 'pending')

    await enqueueAdminNewOrderNotifications(
      admin,
      {
        id: order.id,
        status: 'pending',
        total,
        currency: 'UAH',
        payment_status: 'pending',
        payment_provider,
        customer_name: shipping_address.full_name || null,
        customer_phone: shipping_address.phone || null,
        customer_email: shipping_address.email || null,
        shipping_address,
        notes: cleanNotes,
        items: itemsSummary,
      },
      lowStockItems
    )

    await dispatchPendingNotifications(admin, { orderId: order.id })
  } catch (err) {
    console.error('order notification dispatch error:', err)
  }

  const res = NextResponse.json({ orderId: order.id })

  if (guestToken) {
    res.cookies.set(`zooprofi_order_${order.id}`, guestToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    })
  }

  return res
}
