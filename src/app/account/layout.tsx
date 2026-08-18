import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentProfile } from '@/lib/queries/profile'
import { AccountNav } from '@/components/account-nav'
import { LogoutButton } from '@/components/logout-button'

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await getCurrentProfile()

  if (!profile) {
    redirect('/login?redirect=/account')
  }

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col border-r bg-muted/40">
        <div className="flex h-14 items-center border-b px-4">
          <Link href="/account" className="text-lg font-bold tracking-tight">
            Особистий кабінет
          </Link>
        </div>
        <AccountNav />
        <div className="border-t p-2">
          <LogoutButton className="hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500" />
        </div>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}