import { getLocations } from '@/lib/queries/locations'
import { isWayForPayConfigured } from '@/lib/payment/wayforpay'
import { CheckoutForm } from './checkout-form'

export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const locations = await getLocations()
  return (
    <CheckoutForm
      locations={locations}
      onlinePaymentEnabled={isWayForPayConfigured()}
    />
  )
}
