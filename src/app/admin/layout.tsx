import { getCurrentProfile } from '@/lib/queries/profile'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ClerkProvider } from '@clerk/nextjs'
import { LogoutButton } from '@/components/logout-button'
import {
  Headset,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Package,
  ShoppingCart,
  Users,
  RefreshCw,
  Tag,
  Bookmark,
} from 'lucide-react'

const nav = [
  { href: '/admin', label: 'Панель', icon: LayoutDashboard },
  { href: '/admin/products', label: 'Товари', icon: Package },
  { href: '/admin/brands', label: 'Бренди', icon: Bookmark },
  { href: '/admin/promotions', label: 'Акції', icon: Tag },
  { href: '/admin/orders', label: 'Замовлення', icon: ShoppingCart },
  { href: '/admin/support', label: 'Підтримка', icon: Headset },
  { href: '/admin/reviews', label: 'Відгуки', icon: MessageSquare },
  { href: '/admin/locations', label: 'Магазини', icon: MapPin },
  { href: '/admin/users', label: 'Користувачі', icon: Users },
  { href: '/admin/sync', label: 'Синхронізація', icon: RefreshCw },
]

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await getCurrentProfile()

  if (!profile) {
    redirect('/login?redirect=/admin')
  }
  if (!['admin', 'manager'].includes(profile.role)) {
    redirect('/')
  }

  return (
    <ClerkProvider signInUrl="/login" signUpUrl="/signup">
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col border-r bg-muted/40">
        <div className="flex h-14 items-center border-b px-4">
          <Link href="/admin" className="text-lg font-bold tracking-tight">
            Zooprofi Admin
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t p-3">
          <LogoutButton />
        </div>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
    </ClerkProvider>
  )
}
