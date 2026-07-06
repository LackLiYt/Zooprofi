// Payment provider interface
// Add new providers by implementing PaymentProvider and registering in getPaymentProvider()

export interface PaymentProvider {
  name: string
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>
  verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult>
}

export interface CreatePaymentParams {
  orderId: string
  amount: number
  currency: string
  description: string
  customerEmail: string
  customerPhone?: string
  redirectUrl: string
  webhookUrl: string
}

export interface CreatePaymentResult {
  success: boolean
  paymentUrl?: string
  paymentId?: string
  error?: string
}

export interface VerifyPaymentParams {
  paymentId: string
  orderId: string
  data: Record<string, string>
}

export interface VerifyPaymentResult {
  success: boolean
  paid: boolean
  paymentId: string
}

export function getPaymentProvider(name: string): PaymentProvider {
  const providers: Record<string, () => PaymentProvider> = {
    wayforpay: () => {
      const { WayForPayProvider } = require('./wayforpay')
      return new WayForPayProvider()
    },
    // Add fondy, liqpay, stripe here
  }

  const factory = providers[name]
  if (!factory) throw new Error(`Unknown payment provider: ${name}`)
  return factory()
}
