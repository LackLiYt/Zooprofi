import { createClient } from '@/lib/supabase/server'

export async function getCurrentOrders(limit?: number) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  let query = supabase
    .from('orders')
    .select(
      'id, status, total, currency, payment_status, created_at'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (limit) query = query.limit(limit)

  const { data } = await query
  return data ?? []
}