import Link from 'next/link'
import { HelpCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getCurrentProfile, getLastDelivery } from '@/lib/queries/profile'
import { getCurrentPets } from '@/lib/queries/pets'
import { formatPhoneDisplay } from '@/lib/telegram/phone'
import { userRoleLabels } from '@/lib/user-role-labels'
import { PersonalData } from '@/components/personal-data'
import { Contacts } from '@/components/contacts'
import { Badge } from '@/components/ui/badge'

export default async function AccountOverviewPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const [profile, pets, lastDelivery] = await Promise.all([
    getCurrentProfile(),
    getCurrentPets(),
    getLastDelivery(user.id),
  ])

  if (!profile) return null
  const isStaff = profile.role === 'manager' || profile.role === 'admin'

  return (
    <div className="flex min-h-full flex-col">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Персональні дані
        </h1>
        {isStaff && (
          <Link href="/admin">
            <Badge
              variant="outline"
              className="border-brand/50 bg-brand-light/30 text-foreground hover:bg-brand-light/60"
            >
              {userRoleLabels[profile.role] ?? profile.role} · Адмінка
            </Badge>
          </Link>
        )}
      </div>

      <div className="space-y-8">
        <PersonalData profile={profile} pets={pets ?? []} />

        <Contacts
          userId={profile.id}
          email={user.email ?? ''}
          phone={profile.phone}
          phoneVerifiedAt={profile.phone_verified_at}
          phoneVerifiedVia={profile.phone_verified_via}
          telegramUsername={profile.telegram_username}
          hasTelegram={Boolean(profile.telegram_user_id)}
        />

        <section aria-labelledby="last-delivery-heading">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 id="last-delivery-heading" className="text-base font-semibold text-foreground">
              Остання доставка
            </h2>
            {lastDelivery && (
              <Link
                href={`/orders/${lastDelivery.orderId}`}
                className="text-xs font-medium text-brand-dark underline underline-offset-2 transition-opacity hover:opacity-75"
              >
                Деталі замовлення #{lastDelivery.orderId.slice(0, 8)}
              </Link>
            )}
          </div>

          {lastDelivery ? (
            <dl className="space-y-3 text-sm">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
                <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Дата замовлення</dt>
                <dd className="font-medium text-foreground">
                  {new Date(lastDelivery.createdAt).toLocaleDateString('uk-UA')}
                </dd>
              </div>
              {lastDelivery.recipientName && (
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
                  <dt className="text-muted-foreground sm:w-44 sm:shrink-0">ПІБ отримувача</dt>
                  <dd className="font-medium text-foreground">{lastDelivery.recipientName}</dd>
                </div>
              )}
              {lastDelivery.phone && (
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
                  <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Тел. отримувача</dt>
                  <dd className="font-medium text-foreground">
                    {formatPhoneDisplay(lastDelivery.phone)}
                  </dd>
                </div>
              )}
              {lastDelivery.addressLine && (
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
                  <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Адреса доставки</dt>
                  <dd className="font-medium text-foreground">{lastDelivery.addressLine}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ви ще не оформлювали доставку.{' '}
              <Link
                href="/search"
                className="font-medium text-brand-dark underline underline-offset-2 transition-opacity hover:opacity-75"
              >
                Перейти до каталогу
              </Link>
            </p>
          )}
        </section>
      </div>

      {/* Bottom hint bar matching reference layout, styled in Zooprofi brand colors */}
      <div className="mt-10 flex items-center justify-between gap-4 border-t pt-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-6">
          <p className="text-sm font-semibold text-foreground sm:w-24 sm:shrink-0">Підказка</p>
          <p className="text-sm text-muted-foreground">
            На сторінці зберігаються ваші персональні дані. Ми нікому їх не передаємо і використовуємо,
            щоб зробити ваші подальші покупки та доставку зручнішими.
          </p>
        </div>
        <div
          aria-hidden="true"
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-text-on-brand sm:flex"
        >
          <HelpCircle size={20} />
        </div>
      </div>
    </div>
  )
}
