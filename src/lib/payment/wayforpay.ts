import type { PaymentProvider, CreatePaymentParams, CreatePaymentResult, VerifyPaymentParams, VerifyPaymentResult } from './provider'

export class WayForPayProvider implements PaymentProvider {
  name = 'wayforpay'

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    const merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT
    const secretKey = process.env.WAYFORPAY_SECRET_KEY

    if (!merchantAccount || !secretKey) {
      return { success: false, error: 'WayForPay not configured' }
    }

    const orderData = {
      merchantAccount,
      merchantDomainName: process.env.NEXT_PUBLIC_SITE_URL,
      orderReference: params.orderId,
      orderDate: Math.floor(Date.now() / 1000),
      amount: params.amount,
      currency: params.currency,
      productName: [params.description],
      productPrice: [params.amount],
      productCount: [1],
      clientEmail: params.customerEmail,
      clientPhone: params.customerPhone ?? '',
      returnUrl: params.redirectUrl,
      serviceUrl: params.webhookUrl,
      language: 'UA',
    }

    const merchantSignature = createSignature(orderData, secretKey)
    const payload = { ...orderData, merchantSignature }

    const response = await fetch('https://api.wayforpay.com/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const result = await response.json()

    if (result.reasonCode === '1100' || result.reason === 'OK') {
      return {
        success: true,
        paymentUrl: result.invoiceUrl ?? result.paymentUrl,
        paymentId: result.invoiceUid ?? params.orderId,
      }
    }

    return { success: false, error: result.reason ?? 'Payment creation failed' }
  }

  async verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    const secretKey = process.env.WAYFORPAY_SECRET_KEY
    if (!secretKey) {
      return { success: false, paid: false, paymentId: params.paymentId }
    }

    const merchantAccount = process.env.WAYFORPAY_MERCHANT_ACCOUNT
    const orderData = {
      merchantAccount,
      orderReference: params.orderId,
      apiVersion: 2,
    }

    const merchantSignature = createSignature(orderData, secretKey)

    const response = await fetch('https://api.wayforpay.com/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...orderData, merchantSignature, transactionType: 'CHECK_STATUS' }),
    })

    const result = await response.json()

    return {
      success: result.reasonCode === '1100',
      paid: result.transactionStatus === 'Approved' || result.transactionStatus === 'Settled',
      paymentId: result.transactionId ?? params.paymentId,
    }
  }
}

function createSignature(data: Record<string, unknown>, secret: string): string {
  // WayForPay signature: hmac_md5(secret, merchantAccount;orderReference;amount;currency;...)
  const fields = Object.values(data).flat().filter(Boolean).join(';')
  const crypto = require('crypto')
  return crypto.createHmac('md5', secret).update(fields).digest('hex')
}
