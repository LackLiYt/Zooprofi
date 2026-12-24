import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  dispatchPendingNotifications,
  enqueueAdminNewOrderNotifications,
} from '@/lib/notifications/dispatcher'

export async function POST(request: Request) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  const { items, shipping_address, payment_provider } = await request.json()

  if (!items?.length || !shipping_address) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const { data: products } = await supabase
    .from('products')
    .select('id, sku, name, price, stock_qty')
    .in('id', items.map((i: { productId: number }) => i.productId))
    .eq('is_active', true)

  if (!products || products.length !== items.length) {
    return NextResponse.json({ error: 'Some products not found' }, { status: 400 })
  }

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)
    if (!product || product.stock_qty < item.qty) {
      return NextResponse.json(
        { error: `Insufficient stock for ${product?.name ?? item.productId}` },
        { status: 400 }
      )
    }
  }

  const total = items.reduce((sum: number, item: { productId: number; qty: number }) => {
    const product = products.find((p) => p.id === item.productId)!
    return sum + product.price * item.qty
  }, 0)

  const isGuest = !user
  const guestToken = isGuest ? crypto.randomUUID() : null

  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      user_id: user?.id ?? null,
      guest_token: guestToken,
      total,
      shipping_address,
      payment_provider,
      status: 'pending',
      payment_status: 'pending',
      customer_name: shipping_address.full_name ?? null,
      customer_email: shipping_address.email ?? null,
      customer_phone: shipping_address.phone ?? null,
    })
    .select('id')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const orderItems = items.map((item: { productId: number; qty: number }) => {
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

  const { error: itemsError } = await supabase
    .from('order_items')
    .insert(orderItems)

  if (itemsError) {
    await supabase.from('orders').delete().eq('id', order.id)
    return NextResponse.json({ error: itemsError.message }, { status: 500 })
  }

  const lowStockItems: Array<{ id: number; sku: string; name: string; stock_qty: number }> = []
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)!
    const nextQty = product.stock_qty - item.qty
    await supabase
      .from('products')
      .update({ stock_qty: nextQty })
      .eq('id', item.productId)
    if (nextQty <= 5) {
      lowStockItems.push({
        id: product.id,
        sku: product.sku,
        name: product.name,
        stock_qty: nextQty,
      })
    }
  }

  // Best-effort Telegram notifications (never fail checkout if Telegram is unconfigured or down)
  try {
    const admin = createAdminClient()
    const itemsSummary = orderItems.map((i: { product_name: string; qty: number; unit_price: number }) => ({
      product_name: i.product_name,
      qty: i.qty,
      unit_price: i.unit_price,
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
        customer_name: shipping_address.full_name ?? null,
        customer_phone: shipping_address.phone ?? null,
        customer_email: shipping_address.email ?? null,
        shipping_address,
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
