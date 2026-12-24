'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Heart, LogIn, MessageCircle, User } from 'lucide-react'
import { Menu } from '@base-ui/react/menu'
import { useWishlist } from '@/context/wishlist'
import { createClient } from '@/lib/supabase/client'

export default function UserNav() {
  const [href, setHref] = useState('/login')
  const { count } = useWishlist()

  useEffect(() => {
    const supabase = createClient()

    supabase.auth.getUser().then(({ data }) => {
      setHref(data.user ? '/account' : '/login')
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHref(session?.user ? '/account' : '/login')
    })

    return () => subscription.unsubscribe()
  }, [])

  const isSignedIn = href === '/account'
  const itemClass = 'flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-gray-700 outline-none hover:bg-gray-100 data-[highlighted]:bg-gray-100'

  return (
    <>
      <Link
        href={href}
        className="hidden p-1.5 hover:text-text-on-brand/70 dark:hover:text-foreground/70 transition-colors md:flex"
        aria-label="Профіль"
        title={isSignedIn ? 'Особистий кабінет' : 'Вхід в акаунт'}
      >
        <User size={20} />
      </Link>

      <Menu.Root modal={false}>
        <Menu.Trigger
          className="flex shrink-0 items-center justify-center rounded-md p-1.5 hover:text-text-on-brand/70 dark:hover:text-foreground/70 transition-colors md:hidden"
          aria-label="Профіль"
          title="Профіль"
        >
          <User size={20} aria-hidden="true" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={12} collisionPadding={12} className="z-50 md:hidden">
            <Menu.Popup className="w-56 max-w-[calc(100vw-24px)] rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg outline-none">
              <Menu.LinkItem render={<Link href={href} />} closeOnClick className={itemClass}>
                {isSignedIn ? <User size={19} aria-hidden="true" /> : <LogIn size={19} aria-hidden="true" />}
                {isSignedIn ? 'Особистий кабінет' : 'Увійти в акаунт'}
              </Menu.LinkItem>
              <Menu.LinkItem render={<Link href="/wishlist" />} closeOnClick className={itemClass}>
                <Heart size={19} aria-hidden="true" />
                <span className="flex-1">Обране</span>
                {count > 0 && <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-semibold">{count > 99 ? '99+' : count}</span>}
              </Menu.LinkItem>
              <Menu.LinkItem render={<Link href="/messages" />} closeOnClick className={itemClass}>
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
