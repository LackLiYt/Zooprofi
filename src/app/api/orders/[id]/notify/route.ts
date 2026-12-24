import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'
import {
  dispatchPendingNotifications,
  enqueueAdminOrderEventNotification,
} from '@/lib/notifications/dispatcher'

interface Props {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, { params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`order-notify:${user.id}:${id}`, 5, 5 * 60_000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  let body: { event?: string } = {}
  try {
    body = (await request.json()) as { event?: string }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const event =
    body.event === 'cancelled' ? 'cancelled' : body.event === 'updated' ? 'updated' : null
  if (!event) {
    return NextResponse.json({ error: 'Unsupported event' }, { status: 400 })
  }

  const { data: order } = await supabase
    .from('orders')
    .select(
      'id, user_id, status, total, currency, customer_name, customer_phone, shipping_address, notes, updated_at'
    )
    .eq('id', id)
    .maybeSingle()

  if (!order || order.user_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const shippingAddress = (order.shipping_address as Record<string, string> | null) ?? null
  const effectiveName = shippingAddress?.full_name?.trim() || order.customer_name
  const effectivePhone = shippingAddress?.phone?.trim() || order.customer_phone

  try {
    const admin = createAdminClient()
    if (event === 'cancelled' && order.status === 'cancelled') {
      await enqueueAdminOrderEventNotification(admin, {
        eventType: 'admin_order_cancelled',
        orderId: order.id,
        dedupeSuffix: 'customer',
        payload: {
          total: Number(order.total),
          currency: order.currency,
          customer_name: effectiveName,
          customer_phone: effectivePhone,
          reason: 'Скасовано клієнтом на сайті',
        },
      })
    } else if (event === 'updated') {
      if (order.status !== 'pending') {
        return NextResponse.json({ error: 'Order cannot be modified' }, { status: 400 })
      }
      await enqueueAdminOrderEventNotification(admin, {
        eventType: 'admin_order_updated',
        orderId: order.id,
        dedupeSuffix: order.updated_at ?? 'v1',
        payload: {
          customer_name: effectiveName,
          customer_phone: effectivePhone,
          shipping_address: shippingAddress,
          notes: order.notes,
        },
      })
    }

    const summary = await dispatchPendingNotifications(admin, { orderId: order.id })
    return NextResponse.json({ ok: true, summary })
  } catch (err) {
    console.error('order notify error:', err)
    return NextResponse.json({ ok: true, warning: 'notification_deferred' })
  }
}
