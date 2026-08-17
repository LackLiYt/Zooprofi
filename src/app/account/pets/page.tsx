import { getCurrentPets } from '@/lib/queries/pets'
import { createClient } from '@/lib/supabase/server'
import { PetsManager } from '@/components/pets-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AccountPetsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pets = await getCurrentPets()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">Мої улюбленці</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Улюбленці</CardTitle>
        </CardHeader>
        <CardContent>
          {user ? (
            <PetsManager initialPets={pets} userId={user.id} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}