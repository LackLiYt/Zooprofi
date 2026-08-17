'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, ShoppingCart, PawPrint, MessagesSquare, History } from 'lucide-react'
import { cn } from '@/lib/utils'

const nav = [
  { href: '/account', label: 'Огляд', icon: LayoutDashboard, exact: true },
  { href: '/account/orders', label: 'Мої замовлення', icon: ShoppingCart },
  { href: '/account/pets', label: 'Мої улюбленці', icon: PawPrint },
  { href: '/account/communications', label: 'Історія комунікацій', icon: MessagesSquare },
  { href: '/account/viewed', label: 'Переглянуті товари', icon: History },
]

export function AccountNav() {
  const pathname = usePathname()

  return (
    <nav className="flex-1 space-y-1 p-3">
      {nav.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground',
              active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
            )}
          >
            <Icon size={16} />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}