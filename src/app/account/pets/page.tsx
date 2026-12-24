import { getCurrentPets } from '@/lib/queries/pets'
import { createClient } from '@/lib/supabase/server'
import { PetsManager } from '@/components/pets-manager'

export default async function AccountPetsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pets = await getCurrentPets()

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        Мої улюбленці
      </h1>
      {user ? <PetsManager initialPets={pets} userId={user.id} /> : null}
    </div>
  )
}
