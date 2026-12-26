'use client'

import Link from 'next/link'
import { Heart, MessageCircle, User } from 'lucide-react'
import { Menu } from '@base-ui/react/menu'
import { useWishlist } from '@/context/wishlist'

// Always links to /account: proxy.ts redirects signed-out users to /login.
// Avoids useAuth here so the header does not force ClerkJS onto every page.
export default function UserNav() {
  const href = '/account'
  const { count } = useWishlist()

  const itemClass = 'flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-gray-700 outline-none hover:bg-gray-100 data-[highlighted]:bg-gray-100'

  return (
    <>
      <Link
        href={href}
        className="hidden h-11 w-11 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors md:flex"
        aria-label="Профіль"
        title="Особистий кабінет"
      >
        <User size={20} />
      </Link>

      <Menu.Root modal={false}>
        <Menu.Trigger
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors md:hidden"
          aria-label="Профіль"
          title="Профіль"
        >
          <User size={20} aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={12} collisionPadding={12} className="z-50 md:hidden">
            <Menu.Popup className="w-56 max-w-[calc(100vw-24px)] rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg outline-none">
              <Menu.LinkItem render={<Link href={href} />} closeOnClick className={itemClass}>
                <User size={19} aria-hidden="true" />
                Особистий кабінет
              </Menu.LinkItem>
              <Menu.LinkItem render={<Link href="/wishlist" />} closeOnClick className={itemClass}>
                <Heart size={19} aria-hidden="true" />
                <span className="flex-1">Обране</span>
                {count > 0 && <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-semibold">{count > 99 ? '99+' : count}</span>}
              </Menu.LinkItem>
              <Menu.LinkItem render={<Link href="/account/communications" prefetch={false} />} closeOnClick className={itemClass}>
                <MessageCircle size={19} aria-hidden="true" />
                Повідомлення
              </Menu.LinkItem>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  )
}
