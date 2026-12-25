'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogoutButton } from '@/components/logout-button'
import { cn } from '@/lib/utils'
import {
  Bookmark,
  Headset,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  ShoppingCart,
  Tag,
  Users,
  X,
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

function isActivePath(pathname: string, href: string) {
  if (href === '/admin') return pathname === '/admin'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AdminNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  const currentLabel = nav.find((item) => isActivePath(pathname, item.href))?.label ?? 'Панель'

  return (
    <>
      <div className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur md:hidden">
        <div className="flex h-13 items-center justify-between gap-3 px-4">
          <Link href="/admin" className="min-w-0 truncate text-base font-bold tracking-tight">
            Zooprofi Admin
            <span className="ml-2 text-sm font-normal text-muted-foreground">/ {currentLabel}</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Закрити меню адмінки' : 'Відкрити меню адмінки'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-input bg-background text-foreground transition-colors hover:bg-muted"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {open && (
          <div className="border-t bg-muted/30 p-3">
            <nav className="grid grid-cols-2 gap-1.5" aria-label="Меню адмінки">
              {nav.map(({ href, label, icon: Icon }) => {
                const active = isActivePath(pathname, href)
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </Link>
                )
              })}
            </nav>
            <div className="mt-3 border-t pt-3">
              <LogoutButton />
            </div>
          </div>
        )}
      </div>

      <aside className="hidden w-56 shrink-0 flex-col border-r bg-muted/40 md:flex">
        <div className="flex h-14 items-center border-b px-4">
          <Link href="/admin" className="text-lg font-bold tracking-tight">
            Zooprofi Admin
          </Link>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Меню адмінки">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href)
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon size={16} />
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="border-t p-3">
          <LogoutButton />
        </div>
      </aside>
    </>
  )
}
