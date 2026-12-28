import crypto from 'node:crypto'
import type {
  PaymentProvider,
  CreatePaymentParams,
  CreatePaymentResult,
  VerifyPaymentParams,
  VerifyPaymentResult,
} from './provider'

export function isWayForPayConfigured(): boolean {
  return Boolean(
    process.env.WAYFORPAY_MERCHANT_ACCOUNT?.trim() &&
      process.env.WAYFORPAY_SECRET_KEY?.trim()
  )
}

function extractDomainName(siteUrl?: string): string {
  if (!siteUrl) return 'zooprofi.pp.ua'
  try {
    return new URL(siteUrl).hostname
  } catch {
    return siteUrl.replace(/^https?:\/\//, '').split('/')[0] || 'zooprofi.pp.ua'
  }
}

export function signWayForPayFields(fields: Array<string | number>, secret: string): string {
  const payload = fields.map((v) => String(v)).join(';')
  return crypto.createHmac('md5', secret).update(payload, 'utf8').digest('hex')
}

export function verifyWayForPayWebhookSignature(
  data: {
    merchantAccount?: string
    orderReference?: string
    amount?: string | number
    currency?: string
    authCode?: string
    cardPan?: string
    transactionStatus?: string
    reasonCode?: string | number
    merchantSignature?: string
  },
  secret: string
): boolean {
  if (!data.merchantSignature || !secret) return false
  const expected = signWayForPayFields(
    [
      data.merchantAccount ?? '',
      data.orderReference ?? '',
      data.amount ?? '',
      data.currency ?? '',
      data.authCode ?? '',
      data.cardPan ?? '',
      data.transactionStatus ?? '',
      data.reasonCode ?? '',
    ],
    secret
  )
  const a = Buffer.from(expected.toLowerCase(), 'utf8')
  const b = Buffer.from(String(data.merchantSignature).toLowerCase(), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function buildWayForPayAck(orderReference: string, secret: string, time = Math.floor(Date.now() / 1000)) {
  const status = 'accept'
  const signature = signWayForPayFields([orderReference, status, time], secret)
  return { orderReference, status, time, signature }
}

export class WayForPayProvider implements PaymentProvider {
  name = 'wayforpay'

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    const merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT?.trim()
    const secretKey = process.env.WAYFORPAY_SECRET_KEY?.trim()

    if (!merchantAccount || !secretKey) {
      return { success: false, error: 'WayForPay not configured' }
    }

    const merchantDomainName = extractDomainName(process.env.NEXT_PUBLIC_SITE_URL)
    const orderDate = Math.floor(Date.now() / 1000)
    const amount = Number(params.amount.toFixed(2))
    const productName = [params.description]
    const productCount = [1]
    const productPrice = [amount]

    // WayForPay CREATE_INVOICE signature order:
    // merchantAccount;merchantDomainName;orderReference;orderDate;amount;currency;productName...;productCount...;productPrice...
    const merchantSignature = signWayForPayFields(
      [
        merchantAccount,
        merchantDomainName,
        params.orderId,
        orderDate,
        amount,
        params.currency,
        ...productName,
        ...productCount,
        ...productPrice,
      ],
      secretKey
    )

    const payload = {
      transactionType: 'CREATE_INVOICE',
      apiVersion: 1,
      merchantAccount,
      merchantDomainName,
      merchantSignature,
      orderReference: params.orderId,
      orderDate,
      amount,
      currency: params.currency,
      productName,
      productCount,
      productPrice,
      clientEmail: params.customerEmail,
      clientPhone: params.customerPhone ?? '',
      returnUrl: params.redirectUrl,
      serviceUrl: params.webhookUrl,
      language: 'UA',
    }

    const response = await fetch('https://api.wayforpay.com/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) {
      return { success: false, error: `WayForPay HTTP ${response.status}` }
    }

    const result = (await response.json()) as {
      reasonCode?: number | string
      reason?: string
      invoiceUrl?: string
      paymentUrl?: string
      invoiceUid?: string
    }

    if (Number(result.reasonCode) === 1100 || String(result.reason ?? '').toLowerCase() === 'ok') {
      return {
        success: true,
        paymentUrl: result.invoiceUrl ?? result.paymentUrl,
        paymentId: result.invoiceUid ?? params.orderId,
      }
    }

    return { success: false, error: result.reason ?? 'Payment creation failed' }
  }

  async verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    const secretKey = process.env.WAYFORPAY_SECRET_KEY?.trim()
    const merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT?.trim()
    if (!secretKey || !merchantAccount) {
      return { success: false, paid: false, paymentId: params.paymentId }
    }

    // WayForPay CHECK_STATUS signature order: merchantAccount;orderReference
    const merchantSignature = signWayForPayFields(
      [merchantAccount, params.orderId],
      secretKey
    )

    const response = await fetch('https://api.wayforpay.com/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionType: 'CHECK_STATUS',
        apiVersion: 2,
        merchantAccount,
        orderReference: params.orderId,
        merchantSignature,
      }),
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) {
      return { success: false, paid: false, paymentId: params.paymentId }
    }

    const result = (await response.json()) as {
      reasonCode?: number | string
      transactionStatus?: string
      transactionId?: string
    }

    return {
      success: Number(result.reasonCode) === 1100,
      paid:
        result.transactionStatus === 'Approved' ||
        result.transactionStatus === 'Settled',
      paymentId: result.transactionId ?? params.paymentId,
    }
  }
}
