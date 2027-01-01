import { after, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { evaluatePromoCode } from '@/lib/promos/validation'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { hashAuthToken } from '@/lib/telegram/tokens'
import { getPaymentProvider } from '@/lib/payment/provider'
import { isWayForPayConfigured } from '@/lib/payment/wayforpay'
import {
  dispatchPendingNotifications,
  enqueueAdminNewOrderNotifications,
} from '@/lib/notifications/dispatcher'

const ALLOWED_PAYMENT_METHODS = new Set(['cod', 'online_wayforpay'])

export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`orders:create:${ip}`, 15, 10 * 60_000)) {
    return NextResponse.json(
      { error: 'Забагато спроб оформлення замовлення. Спробуйте через кілька хвилин.' },
      { status: 429 }
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let payload: {
    items?: Array<{ productId: unknown; qty: unknown }>
    shipping_address?: Record<string, unknown>
    payment_provider?: unknown
    payment_method?: unknown
    notes?: unknown
    promo_code?: unknown
  }
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const rawItems = Array.isArray(payload.items) ? payload.items : []
  const rawAddress =
    payload.shipping_address &&
    typeof payload.shipping_address === 'object' &&
    !Array.isArray(payload.shipping_address)
      ? payload.shipping_address
      : null

  if (rawItems.length === 0 || rawItems.length > 100 || !rawAddress) {
    return NextResponse.json({ error: 'Заповніть обов’язкові поля замовлення' }, { status: 400 })
  }

  const items = rawItems.map((i) => ({
    productId: Number(i.productId),
    qty: Number(i.qty),
  }))

  for (const item of items) {
    if (!Number.isInteger(item.productId) || item.productId <= 0) {
      return NextResponse.json({ error: 'Некоректний товар у замовленні' }, { status: 400 })
    }
    if (!Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 999) {
      return NextResponse.json({ error: 'Некоректна кількість товару' }, { status: 400 })
    }
  }

  const uniqueProductIds = Array.from(new Set(items.map((i) => i.productId)))
  if (uniqueProductIds.length !== items.length) {
    return NextResponse.json({ error: 'Дубльовані позиції в замовленні' }, { status: 400 })
  }

  const fullName = typeof rawAddress.full_name === 'string' ? rawAddress.full_name.trim().slice(0, 120) : ''
  const rawPhone = typeof rawAddress.phone === 'string' ? rawAddress.phone.trim() : ''
  const normalizedPhone = normalizePhoneE164(rawPhone) ?? rawPhone
  const email = typeof rawAddress.email === 'string' ? rawAddress.email.trim().slice(0, 160) : ''
  const deliveryMethod =
    rawAddress.delivery_method === 'pickup' ? 'pickup' : 'nova_poshta'

  if (fullName.length < 2) {
    return NextResponse.json({ error: 'Вкажіть ім’я та прізвище отримувача' }, { status: 400 })
  }
  if (!normalizedPhone || normalizedPhone.replace(/\D/g, '').length < 10) {
    return NextResponse.json({ error: 'Вкажіть коректний номер телефону' }, { status: 400 })
  }

  let shippingAddress: Record<string, string>
  if (deliveryMethod === 'pickup') {
    const store = typeof rawAddress.store === 'string' ? rawAddress.store.trim().slice(0, 200) : ''
    if (!store) {
      return NextResponse.json({ error: 'Оберіть магазин для самовивозу' }, { status: 400 })
    }
    shippingAddress = {
      full_name: fullName,
      phone: normalizedPhone,
      email,
      delivery_method: 'pickup',
      store,
    }
  } else {
    const city = typeof rawAddress.city === 'string' ? rawAddress.city.trim().slice(0, 100) : ''
    const npBranch =
      typeof rawAddress.np_branch === 'string' ? rawAddress.np_branch.trim().slice(0, 200) : ''
    if (city.length < 2 || npBranch.length < 1) {
      return NextResponse.json(
        { error: 'Вкажіть місто та відділення Нової Пошти' },
        { status: 400 }
      )
    }
    shippingAddress = {
      full_name: fullName,
      phone: normalizedPhone,
      email,
      delivery_method: 'nova_poshta',
      city,
      np_branch: npBranch,
    }
  }

  const wayforpayReady = isWayForPayConfigured()
  const rawPaymentMethod =
    typeof payload.payment_method === 'string' && payload.payment_method.trim()
      ? payload.payment_method.trim()
      : null

  let paymentMethod: 'cod' | 'online_wayforpay'
  if (rawPaymentMethod) {
    if (!ALLOWED_PAYMENT_METHODS.has(rawPaymentMethod)) {
      return NextResponse.json({ error: 'Непідтримуваний спосіб оплати' }, { status: 400 })
    }
    paymentMethod = rawPaymentMethod as 'cod' | 'online_wayforpay'
  } else if (payload.payment_provider === 'wayforpay' && wayforpayReady) {
    paymentMethod = 'online_wayforpay'
  } else {
    paymentMethod = 'cod'
  }

  if (paymentMethod === 'online_wayforpay' && !wayforpayReady) {
    return NextResponse.json(
      { error: 'Онлайн-оплата тимчасово недоступна. Оберіть оплату при отриманні.' },
      { status: 400 }
    )
  }

  const paymentProvider = paymentMethod === 'online_wayforpay' ? 'wayforpay' : null

  const cleanNotes =
    typeof payload.notes === 'string' && payload.notes.trim()
      ? payload.notes.trim().slice(0, 1000)
      : null

  const promoCodeStr =
    typeof payload.promo_code === 'string' && payload.promo_code.trim()
      ? payload.promo_code.trim()
      : null

  const admin = createAdminClient()

  const { data: products } = await admin
    .from('products')
    .select('id, sku, name, price, stock_qty')
    .in('id', uniqueProductIds)
    .eq('is_active', true)

  if (!products || products.length !== items.length) {
    return NextResponse.json({ error: 'Деякі товари вже недоступні' }, { status: 400 })
  }

  const productById = new Map(products.map((p) => [p.id, p]))

  for (const item of items) {
    const product = productById.get(item.productId)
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
        const product = productById.get(item.productId)!
        return sum + Number(product.price) * item.qty
      }, 0) * 100
    ) / 100

  // Server-side promo validation & atomic claim
  let promoId: number | null = null
  let discountAmount = 0
  let total = subtotal

  if (promoCodeStr) {
    const evalRes = await evaluatePromoCode(admin, {
      code: promoCodeStr,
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
    await admin.rpc('release_promo_code_use', { p_promo_code_id: promoId })
  }

  // Atomic stock decrement with atomic rollback RPC if any product runs out concurrently
  const decremented: Array<{ productId: number; qty: number }> = []
  const lowStockItems: Array<{ id: number; sku: string; name: string; stock_qty: number }> = []

  const restoreStockAndPromo = async () => {
    for (const prev of decremented) {
      await admin.rpc('restore_product_stock_atomic', {
        p_product_id: prev.productId,
        p_qty: prev.qty,
      })
    }
    await refundPromoClaim()
  }

  for (const item of items) {
    const product = productById.get(item.productId)!
    const { data: nextQty, error: stockErr } = await admin.rpc('decrement_product_stock_atomic', {
      p_product_id: item.productId,
      p_qty: item.qty,
    })

    if (stockErr || nextQty === null) {
      await restoreStockAndPromo()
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

  const isGuest = !user
  const guestToken = isGuest ? crypto.randomUUID() : null
  const guestTokenHash = guestToken ? hashAuthToken(guestToken) : null

  const { data: order, error } = await admin
    .from('orders')
    .insert({
      user_id: user?.id ?? null,
      guest_token: guestToken,
      guest_token_hash: guestTokenHash,
      subtotal,
      discount_amount: discountAmount,
      total,
      promo_code_id: promoId,
      shipping_address: shippingAddress,
      payment_method: paymentMethod,
      payment_provider: paymentProvider,
      status: 'pending',
      payment_status: 'pending',
      notes: cleanNotes,
      customer_name: fullName || null,
      customer_email: email || null,
      customer_phone: normalizedPhone || null,
    })
    .select('id')
    .single()

  if (error || !order) {
    await restoreStockAndPromo()
    console.error('Order insert error:', error?.message)
    return NextResponse.json({ error: 'Не вдалося створити замовлення' }, { status: 500 })
  }

  const orderItems = items.map((item) => {
    const product = productById.get(item.productId)!
    return {
      order_id: order.id,
      product_id: product.id,
      product_name: product.name,
      product_sku: product.sku,
      qty: item.qty,
      unit_price: product.price,
    }
  })

  const { error: itemsError } = await admin.from('order_items').insert(orderItems)
  if (itemsError) {
    await admin.from('orders').delete().eq('id', order.id)
    await restoreStockAndPromo()
    console.error('Order items insert error:', itemsError.message)
    return NextResponse.json({ error: 'Не вдалося зберегти товари замовлення' }, { status: 500 })
  }

  if (promoId && user) {
    const { error: usageErr } = await admin.from('promo_code_usages').insert({
      promo_code_id: promoId,
      user_id: user.id,
      order_id: order.id,
      discount_amount: discountAmount,
    })
    if (usageErr) {
      await admin.from('orders').delete().eq('id', order.id)
      await restoreStockAndPromo()
      if (usageErr.code === '23505') {
        return NextResponse.json(
          { error: 'Цей персональний промокод уже було використано.' },
          { status: 409 }
        )
      }
      console.error('promo_code_usages insert error:', usageErr.message)
      return NextResponse.json({ error: 'Помилка застосування промокоду' }, { status: 500 })
    }
  }

  // Clear authenticated user's server cart so redirects/refreshes never restore ordered items
  if (user) {
    try {
      const { data: userCart } = await admin
        .from('carts')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (userCart?.id) {
        await admin.from('cart_items').delete().eq('cart_id', userCart.id)
      }
    } catch (err) {
      console.error('order cart cleanup error:', err)
    }
  }

  // Optional online payment invoice when customer selected WayForPay
  let paymentUrl: string | undefined
  if (paymentMethod === 'online_wayforpay' && wayforpayReady && total > 0) {
    try {
      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.pp.ua').replace(/\/+$/, '')
      const payRes = await getPaymentProvider('wayforpay').createPayment({
        orderId: order.id,
        amount: total,
        currency: 'UAH',
        description: `Замовлення Zooprofi #${order.id.slice(0, 8)}`,
        customerEmail: email || user?.email || 'orders@zooprofi.ua',
        customerPhone: normalizedPhone,
        redirectUrl: `${siteUrl}/orders/${order.id}`,
        webhookUrl: `${siteUrl}/api/payments/wayforpay/webhook`,
      })
      if (payRes.success && payRes.paymentUrl) {
        paymentUrl = payRes.paymentUrl
        if (payRes.paymentId) {
          await admin.from('orders').update({ payment_id: payRes.paymentId }).eq('id', order.id)
        }
      }
    } catch (err) {
      console.error('WayForPay invoice error:', err)
    }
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
          shipping_address: shippingAddress,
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
        payment_method: paymentMethod,
        payment_provider: paymentProvider,
        customer_name: fullName || null,
        customer_phone: normalizedPhone || null,
        customer_email: email || null,
        shipping_address: shippingAddress,
        notes: cleanNotes,
        items: itemsSummary,
      },
      lowStockItems
    )

    after(async () => {
      try {
        await dispatchPendingNotifications(admin, { orderId: order.id })
      } catch (err) {
        console.error('order notification after() dispatch error:', err)
      }
    })
  } catch (err) {
    console.error('order notification dispatch error:', err)
  }

  const res = NextResponse.json({
    orderId: order.id,
    ...(paymentUrl ? { paymentUrl } : {}),
  })

  if (guestToken) {
    res.cookies.set(`zooprofi_order_${order.id}`, guestToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    })
  }

  return res
}
