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
    body = (await request.json()) as WayForPayWebhookBody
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
    .select('id, total, payment_status')
    .eq('id', orderId)
    .maybeSingle()

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  }

  const paid =
    body.transactionStatus === 'Approved' || body.transactionStatus === 'Settled'
  const declined =
    body.transactionStatus === 'Declined' || body.transactionStatus === 'Expired'

  if (paid && order.payment_status !== 'paid') {
    const amountMatches = Math.abs(Number(body.amount) - Number(order.total)) <= 0.01
    if (amountMatches) {
      await admin
        .from('orders')
        .update({
          payment_status: 'paid',
          payment_id: body.transactionId ?? body.authCode ?? orderId,
        })
        .eq('id', orderId)
      revalidatePath(`/orders/${orderId}`)
      revalidatePath('/admin/orders')
      revalidatePath(`/admin/orders/${orderId}`)
    }
  } else if (declined && order.payment_status === 'pending') {
    await admin
      .from('orders')
      .update({ payment_status: 'failed' })
      .eq('id', orderId)
    revalidatePath(`/orders/${orderId}`)
  }

  return NextResponse.json(buildWayForPayAck(orderId, secretKey))
}
