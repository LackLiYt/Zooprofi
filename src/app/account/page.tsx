import { redirect } from 'next/navigation'
import { getCurrentProfile } from '@/lib/queries/profile'
import { createClient } from '@/lib/supabase/server'
import { LogoutButton } from '@/components/logout-button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AccountPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?redirect=/account')
  }

  const profile = await getCurrentProfile()

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl font-bold mb-6">Особистий кабінет</h1>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Профіль</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="font-medium">Ім&apos;я:</span>{' '}
            {profile?.full_name || '—'}
          </p>
          <p>
            <span className="font-medium">Email:</span> {user.email}
          </p>
          <p>
            <span className="font-medium">Роль:</span> {profile?.role || 'customer'}
          </p>
          <p>
            <span className="font-medium">Телефон:</span> {profile?.phone || '—'}
          </p>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Сесія</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <p className="text-green-600 font-medium">
            Ви авторизовані. Сесія дійсна.
          </p>
          <p className="mt-1 text-muted-foreground">
            Додаткові дані кабінету (замовлення, адреси, історія) з&apos;являться тут згодом.
          </p>
        </CardContent>
      </Card>

      <LogoutButton />
    </div>
  )
}