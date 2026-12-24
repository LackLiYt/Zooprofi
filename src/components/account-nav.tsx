'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ShoppingCart,
  Heart,
  PawPrint,
  Tag,
  MessageSquare,
  User,
  Eye,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/account/orders', label: 'Мої замовлення', icon: ShoppingCart },
  { href: '/wishlist', label: 'Обрані товари', icon: Heart },
  { href: '/account/promotions', label: 'Персональні акції', icon: Tag },
  { href: '/account/pets', label: 'Мої улюбленці', icon: PawPrint },
  { href: '/account/communications', label: 'Історія комунікацій', icon: MessageSquare },
  { href: '/account', label: 'Персональні дані', icon: User, exact: true },
  { href: '/account/viewed', label: 'Переглянуті товари', icon: Eye },
]

export function AccountNav({
  orientation = 'vertical',
}: {
  orientation?: 'vertical' | 'horizontal'
}) {
  const pathname = usePathname()

  if (orientation === 'horizontal') {
    return (
      <nav
        aria-label="Навігація особистого кабінету"
        className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {navItems.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'border-brand bg-brand-light/40 text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <Icon size={14} className={active ? 'text-brand-dark' : 'text-muted-foreground'} />
              {label}
            </Link>
          )
        })}
      </nav>
    )
  }

  return (
    <nav aria-label="Навігація особистого кабінету" className="space-y-0.5 p-2">
      {navItems.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors',
              active
                ? 'bg-brand-light/40 font-semibold text-foreground'
                : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            )}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-brand"
              />
            )}
            <Icon
              size={17}
              className={cn('shrink-0', active ? 'text-brand-dark' : 'text-muted-foreground/80')}
            />
            <span className="truncate">{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
