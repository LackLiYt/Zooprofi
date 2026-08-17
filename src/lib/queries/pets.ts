import { createClient } from '@/lib/supabase/server'

export async function getCurrentPets() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('pets')
    .select('id, name, species, breed, gender, birth_date, details')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  return data ?? []
}