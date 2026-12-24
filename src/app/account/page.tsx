import Link from 'next/link'
import { getCurrentProfile } from '@/lib/queries/profile'
import { getCurrentPets } from '@/lib/queries/pets'
import { createClient } from '@/lib/supabase/server'
import { PersonalData } from '@/components/personal-data'
import { Contacts } from '@/components/contacts'
import { OrdersSummary } from '@/components/orders-summary'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Button } from '@/components/ui/button'
import { userRoleLabels } from '@/lib/user-role-labels'
import { PetsManager } from '@/components/pets-manager'

import { getCurrentOrders } from '@/lib/queries/orders'

export default async function AccountOverviewPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const profile = await getCurrentProfile()
  const pets = await getCurrentPets()
  const orders = await getCurrentOrders(3)
  if (!user || !profile) return null

  const isStaff = profile.role === 'manager' || profile.role === 'admin'

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Огляд</h1>
        {isStaff && (
          <Badge variant="outline">{userRoleLabels[profile.role] ?? profile.role}</Badge>
        )}
      </div>

      <ProgressBar progress={profile.progress ?? 50} label="Novice" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Персональні дані</CardTitle>
        </CardHeader>
        <CardContent>
          <PersonalData profile={profile} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Контакти</CardTitle>
        </CardHeader>
        <CardContent>
          <Contacts
            userId={profile.id}
            email={user.email ?? ''}
            phone={profile.phone}
            phoneVerifiedAt={profile.phone_verified_at}
            phoneVerifiedVia={profile.phone_verified_via}
            telegramUsername={profile.telegram_username}
            hasTelegram={Boolean(profile.telegram_user_id)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Останні замовлення</CardTitle>
            <Button variant="link" size="sm" nativeButton={false} render={<Link href="/account/orders" />}>
              Всі замовлення
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <OrdersSummary
            orders={orders}
            emptyText="Замовлень ще немає"
          />
        </CardContent>
      </Card>

      <div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Бейди</CardTitle>
          </CardHeader>
          <CardContent>
            {pets && pets.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {pets.map((pet: { id: string; species: string }) => (
                  <Badge key={pet.id} variant="outline">
                    {({ cat: 'кіт', dog: 'собака' } as Record<string, string>)[pet.species] ?? 'піт'}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Додайте улюбленця, щоб отримати бейд</p>
            )}
          </CardContent>
        </Card>
      </div>

      <PetsManager initialPets={pets} userId={profile.id} />
    </div>
  )
}