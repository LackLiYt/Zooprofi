import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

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

  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      user_id: user.id,
      total,
      shipping_address,
      payment_provider,
      status: 'pending',
      payment_status: 'pending',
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

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId)!
    await supabase
      .from('products')
      .update({ stock_qty: product.stock_qty - item.qty })
      .eq('id', item.productId)
  }

  return NextResponse.json({ orderId: order.id })
}
