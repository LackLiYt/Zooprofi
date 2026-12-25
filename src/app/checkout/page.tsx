import { getLocations } from '@/lib/queries/locations'
import { isWayForPayConfigured } from '@/lib/payment/wayforpay'
import { createClient } from '@/lib/supabase/server'
import { isSyntheticEmail } from '@/lib/telegram/phone'
import { CheckoutForm, type CheckoutInitialData } from './checkout-form'

export const dynamic = 'force-dynamic'

export default async function CheckoutPage() {
  const [locations, supabase] = await Promise.all([getLocations(), createClient()])
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let initialData: CheckoutInitialData | undefined
  if (user) {
    const synthetic = isSyntheticEmail(user.email)
    const [{ data: profile }, { data: lastOrder }] = await Promise.all([
      supabase.from('profiles').select('full_name, phone').eq('id', user.id).single(),
      supabase
        .from('orders')
        .select('shipping_address')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])
    const addr = lastOrder?.shipping_address as
      | { city?: string; np_branch?: string; delivery_method?: DeliveryMethodAlias }
      | null
      | undefined
    initialData = {
      fullName: profile?.full_name || (user.user_metadata?.full_name as string | undefined) || '',
      phone: profile?.phone || '',
      email: synthetic ? '' : (user.email ?? ''),
      isSyntheticUser: synthetic,
      userEmail: synthetic ? null : (user.email ?? null),
      lastCity: addr?.city || '',
      lastNpBranch: addr?.np_branch || '',
      lastDeliveryMethod: addr?.delivery_method,
    }
  }

  return (
    <CheckoutForm locations={locations} onlinePaymentEnabled={isWayForPayConfigured()} initialData={initialData} />
  )
}

type DeliveryMethodAlias = 'nova_poshta' | 'pickup'
