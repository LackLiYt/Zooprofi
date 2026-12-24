import { createClient } from '@/lib/supabase/server'

export async function getCurrentProfile() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from('profiles')
    .select(
      'id, full_name, first_name, last_name, middle_name, birth_date, phone, role, progress, telegram_user_id, telegram_username, phone_verified_at, phone_verified_via'
    )
    .eq('id', user.id)
    .single()

  return data
}
