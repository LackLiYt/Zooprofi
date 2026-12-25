import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ClerkProvider } from '@clerk/nextjs'
import { Award, SquarePen } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getAccountSidebarStats, getCurrentProfile } from '@/lib/queries/profile'
import { formatPhoneDisplay, isSyntheticEmail } from '@/lib/telegram/phone'
import { AccountNav } from '@/components/account-nav'
import { LogoutButton } from '@/components/logout-button'
import { ProgressBar } from '@/components/ui/progress-bar'

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?redirect=/account')
  }

  const [profile, stats] = await Promise.all([
    getCurrentProfile(),
    getAccountSidebarStats(user.id),
  ])

  if (!profile) {
    return (
      <ClerkProvider signInUrl="/login" signUpUrl="/signup">
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-foreground">Профіль тимчасово недоступний</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Не вдалося завантажити дані профілю. Спробуйте оновити сторінку або увійти повторно.
        </p>
        <div className="mt-4 flex justify-center">
          <LogoutButton />
        </div>
      </div>
      </ClerkProvider>
    )
  }

  const displayName =
    [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim() ||
    profile.full_name?.trim() ||
    'Клієнт Zooprofi'

  const monogramSource =
    profile.first_name?.trim() ||
    profile.full_name?.trim() ||
    (!isSyntheticEmail(user.email) ? user.email?.trim() : '') ||
    'Z'
  const monogram = monogramSource.charAt(0).toUpperCase()

  const displayPhone = profile.phone ? formatPhoneDisplay(profile.phone) : 'Не вказано'
  const displayEmail = !isSyntheticEmail(user.email) && user.email ? user.email : '—'
  const tierLabel = profile.pet_tier?.trim() || 'Novice'
  const progress = profile.progress ?? 50

  return (
    <ClerkProvider signInUrl="/login" signUpUrl="/signup">
    <div className="min-h-[calc(100vh-140px)] bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-6 lg:py-8">
        {/* Mobile header + horizontal pill nav */}
        <div className="mb-4 space-y-3 lg:hidden">
          <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-text-on-brand">
                {monogram}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">{displayPhone}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Link
                href="/account"
                aria-label="Редагувати профіль"
                className="rounded-lg p-2 text-brand-dark transition-colors hover:bg-brand-light/40"
              >
                <SquarePen size={17} />
              </Link>
              <LogoutButton variant="nav" className="w-auto px-2.5 py-2 text-xs" />
            </div>
          </div>
          <AccountNav orientation="horizontal" />
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Desktop sticky sidebar */}
          <aside className="hidden w-[290px] shrink-0 space-y-3 lg:sticky lg:top-6 lg:block">
            {/* Profile card */}
            <div className="rounded-2xl border bg-card p-5 shadow-xs">
              <div className="flex items-start gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-2xl font-bold text-text-on-brand">
                  {monogram}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                    <Link
                      href="/account"
                      aria-label="Редагувати персональні дані"
                      title="Персональні дані"
                      className="shrink-0 text-brand-dark transition-opacity hover:opacity-75"
                    >
                      <SquarePen size={15} />
                    </Link>
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Номер мобільного</p>
                      <p className="font-medium text-foreground">{displayPhone}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">E-mail</p>
                      <p className="truncate font-medium text-foreground">{displayEmail}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Loyalty / Progress card (real Zooprofi data) */}
            <div className="rounded-2xl border bg-card p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand-dark">
                    <Award size={18} />
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Рівень акаунта</p>
                    <p className="text-sm font-bold text-foreground">{tierLabel}</p>
                  </div>
                </div>
                <Link
                  href="/account/orders"
                  className="text-xs font-medium text-brand-dark transition-opacity hover:opacity-75"
                >
                  Історія
                </Link>
              </div>

              <ProgressBar progress={progress} label={tierLabel} />

              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link
                  href="/account/orders"
                  className="rounded-xl bg-muted/60 px-3 py-2 transition-colors hover:bg-muted"
                >
                  <p className="text-[11px] text-muted-foreground">Замовлень</p>
                  <p className="text-sm font-bold text-foreground">{stats.ordersCount}</p>
                </Link>
                <Link
                  href="/account/pets"
                  className="rounded-xl bg-muted/60 px-3 py-2 transition-colors hover:bg-muted"
                >
                  <p className="text-[11px] text-muted-foreground">Улюбленців</p>
                  <p className="text-sm font-bold text-foreground">{stats.petsCount}</p>
                </Link>
              </div>
            </div>

            {/* Navigation card */}
            <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
              <AccountNav />
              <div className="border-t p-2">
                <LogoutButton variant="nav" />
              </div>
            </div>
          </aside>

          {/* Main content card */}
          <main className="min-w-0 flex-1 rounded-2xl border bg-card p-5 shadow-xs sm:p-8">
            {children}
          </main>
        </div>
      </div>
    </div>
    </ClerkProvider>
  )
}
