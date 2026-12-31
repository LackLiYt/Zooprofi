'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LayoutGrid, ShoppingCart, User } from 'lucide-react'
import { useCart } from '@/context/cart'
import { cn } from '@/lib/utils'

export function MobileBottomNav() {
  const pathname = usePathname()
  const { totalItems, hydrated } = useCart()

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const catalogActive =
    isActive('/catalog') || pathname.startsWith('/categories') || isActive('/promotions')
  const itemClass = (active: boolean) =>
    cn(
      'relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 text-[11px] leading-none font-medium whitespace-nowrap transition-colors',
      active ? 'bg-brand/15 text-text-on-brand' : 'text-muted-foreground hover:text-foreground'
    )

  return (
    <nav
      aria-label="Мобільна навігація"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto h-16 max-w-md rounded-full border border-border/80 bg-card/95 p-1.5 shadow-[0_8px_28px_rgba(47,54,64,0.14)] backdrop-blur-md md:hidden"
    >
      <div className="flex h-full items-stretch gap-1">
        <Link
          href="/"
          aria-current={pathname === '/' ? 'page' : undefined}
          className={itemClass(pathname === '/')}
        >
          <Home size={22} aria-hidden="true" />
          <span>Головна</span>
        </Link>

        <Link
          href="/catalog"
          aria-current={catalogActive ? 'page' : undefined}
          className={itemClass(catalogActive)}
        >
          <LayoutGrid size={22} aria-hidden="true" />
          <span>Каталог</span>
        </Link>

        <Link
          href="/cart"
          aria-current={isActive('/cart') ? 'page' : undefined}
          className={itemClass(isActive('/cart'))}
        >
          <span className="relative">
            <ShoppingCart size={22} aria-hidden="true" />
            {hydrated && totalItems > 0 && (
              <span
                role="status"
                aria-atomic="true"
                aria-label={`У кошику: ${totalItems}`}
                className="absolute -right-2.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold leading-none tabular-nums text-text-on-brand"
              >
                {totalItems > 99 ? '99+' : totalItems}
              </span>
            )}
          </span>
          <span>Кошик</span>
        </Link>

        <Link
          href="/account"
          aria-current={isActive('/account') ? 'page' : undefined}
          className={itemClass(isActive('/account'))}
        >
          <User size={22} aria-hidden="true" />
          <span>Кабінет</span>
        </Link>
      </div>
    </nav>
  )
}
