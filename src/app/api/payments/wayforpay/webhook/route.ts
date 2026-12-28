import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  buildWayForPayAck,
  verifyWayForPayWebhookSignature,
} from '@/lib/payment/wayforpay'

interface WayForPayWebhookBody {
  merchantAccount?: string
  orderReference?: string
  amount?: string | number
  currency?: string
  authCode?: string
  cardPan?: string
  transactionStatus?: string
  reasonCode?: string | number
  merchantSignature?: string
  transactionId?: string
}

export async function POST(request: Request) {
  const secretKey = process.env.WAYFORPAY_SECRET_KEY?.trim()
  const merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT?.trim()
  if (!secretKey || !merchantAccount) {
    return NextResponse.json({ error: 'WayForPay not configured' }, { status: 503 })
  }

  let body: WayForPayWebhookBody
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }
    body = parsed as WayForPayWebhookBody
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (
    body.merchantAccount !== merchantAccount ||
    !body.orderReference ||
    !verifyWayForPayWebhookSignature(body, secretKey)
  ) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const orderId = body.orderReference.trim()
  const admin = createAdminClient()

  const { data: order } = await admin
    .from('orders')
    .select('id, total, currency, payment_status')
    .eq('id', orderId)
    .maybeSingle()

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  }

  const rawStatus = (body.transactionStatus ?? '').trim()
  const mappedTxStatus =
    rawStatus === 'Approved'
      ? 'approved'
      : rawStatus === 'Settled'
        ? 'settled'
        : rawStatus === 'Declined'
          ? 'declined'
          : rawStatus === 'Expired'
            ? 'expired'
            : rawStatus === 'Refunded'
              ? 'refunded'
              : 'pending'

  const externalId = body.transactionId ?? body.authCode ?? null
  const amountNum = Number(body.amount)
  const currency = (body.currency ?? order.currency ?? 'UAH').trim().toUpperCase()
  const idempotencyKey = `wayforpay:${orderId}:${externalId ?? 'none'}:${mappedTxStatus}:${Number.isFinite(amountNum) ? amountNum.toFixed(2) : 'na'}`

  const { error: txError } = await admin.from('payment_transactions').upsert(
    {
      order_id: orderId,
      provider: 'wayforpay',
      external_id: externalId,
      idempotency_key: idempotencyKey,
      amount: Number.isFinite(amountNum) && amountNum >= 0 ? amountNum : Number(order.total),
      currency,
      status: mappedTxStatus,
      reason_code: body.reasonCode != null ? String(body.reasonCode) : null,
      raw_payload: body as unknown as Record<string, unknown>,
    },
    { onConflict: 'idempotency_key', ignoreDuplicates: true }
  )
  // No ACK on storage failure: WayForPay retries until we persist the transaction.
  if (txError) {
    console.error('WayForPay webhook transaction upsert error:', txError.message)
    return NextResponse.json({ error: 'Temporary storage error' }, { status: 500 })
  }

  const currencyMatches = currency === String(order.currency ?? 'UAH').toUpperCase()
  const paid = rawStatus === 'Approved' || rawStatus === 'Settled'
  const declined = rawStatus === 'Declined' || rawStatus === 'Expired'

  if (paid && order.payment_status !== 'paid' && order.payment_status !== 'refunded') {
    const amountMatches = Math.abs(amountNum - Number(order.total)) <= 0.01
    if (amountMatches && currencyMatches) {
      const { error: paidErr } = await admin
        .from('orders')
        .update({
          payment_status: 'paid',
          payment_id: externalId ?? orderId,
        })
        .eq('id', orderId)
      if (paidErr) {
        console.error('WayForPay webhook order paid update error:', paidErr.message)
        return NextResponse.json({ error: 'Temporary storage error' }, { status: 500 })
      }
      revalidatePath(`/orders/${orderId}`)
      revalidatePath('/admin/orders')
      revalidatePath(`/admin/orders/${orderId}`)
    }
  } else if (declined && order.payment_status === 'pending') {
    const { error: failErr } = await admin
      .from('orders')
      .update({ payment_status: 'failed' })
      .eq('id', orderId)
    if (failErr) {
      console.error('WayForPay webhook order failed update error:', failErr.message)
      return NextResponse.json({ error: 'Temporary storage error' }, { status: 500 })
    }
    revalidatePath(`/orders/${orderId}`)
  } else if (rawStatus === 'Refunded' && order.payment_status === 'paid') {
    const { error: refundErr } = await admin
      .from('orders')
      .update({ payment_status: 'refunded' })
      .eq('id', orderId)
    if (refundErr) {
      console.error('WayForPay webhook order refunded update error:', refundErr.message)
      return NextResponse.json({ error: 'Temporary storage error' }, { status: 500 })
    }
    revalidatePath(`/orders/${orderId}`)
    revalidatePath('/admin/orders')
    revalidatePath(`/admin/orders/${orderId}`)
  }

  return NextResponse.json(buildWayForPayAck(orderId, secretKey))
}
