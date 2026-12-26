'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutGrid, Search, ShoppingCart, User } from 'lucide-react'
import { useCart } from '@/context/cart'
import { cn } from '@/lib/utils'
import { OPEN_CATEGORIES_EVENT } from '@/components/mobile-category-menu'

export function MobileBottomNav() {
  const pathname = usePathname()
  const { totalItems, hydrated } = useCart()

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const itemClass = (active: boolean) =>
    cn(
      'relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium transition-colors',
      active ? 'text-brand-dark' : 'text-muted-foreground hover:text-foreground'
    )

  return (
    <nav
      aria-label="Мобільна навігація"
      className="fixed inset-x-0 bottom-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))] border-t bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex h-full max-w-7xl items-stretch">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_CATEGORIES_EVENT))}
          aria-label="Каталог"
          className={itemClass(pathname.startsWith('/categories'))}
        >
          <LayoutGrid size={22} aria-hidden="true" />
          <span>Каталог</span>
        </button>

        <Link
          href="/search"
          aria-current={isActive('/search') ? 'page' : undefined}
          className={itemClass(isActive('/search'))}
        >
          <Search size={22} aria-hidden="true" />
          <span>Пошук</span>
        </Link>

        <Link
          href="/cart"
          aria-current={isActive('/cart') ? 'page' : undefined}
          className={itemClass(isActive('/cart'))}
        >
          <span className="relative">
            <ShoppingCart size={22} aria-hidden="true" />
            {hydrated && totalItems > 0 && (
              <span className="absolute -right-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold leading-none text-text-on-brand">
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
          <span>Профіль</span>
        </Link>
      </div>
    </nav>
  )
}
