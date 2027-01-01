'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageCircle } from 'lucide-react'

export const NOTIFICATIONS_READ_EVENT = 'zooprofi:notifications-read'

export function NotificationsLink() {
  const pathname = usePathname()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    function handleRead() {
      setUnread(0)
    }
    window.addEventListener(NOTIFICATIONS_READ_EVENT, handleRead)
    return () => window.removeEventListener(NOTIFICATIONS_READ_EVENT, handleRead)
  }, [])

  useEffect(() => {
    if (pathname === '/account/communications') return
    let cancelled = false
    fetch('/api/notifications/unread', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { unread?: unknown } | null) => {
        if (cancelled) return
        const next = Number(data?.unread ?? 0)
        setUnread(Number.isFinite(next) && next > 0 ? Math.trunc(next) : 0)
      })
      .catch(() => {
        /* ignore offline errors */
      })
    return () => {
      cancelled = true
    }
  }, [pathname])

  const label = unread > 0 ? `Повідомлення: ${unread} непрочитаних` : 'Повідомлення'

  return (
    <Link
      href="/account/communications"
      prefetch={false}
      className="relative flex h-11 w-11 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors"
      aria-label={label}
      title="Повідомлення"
    >
      <MessageCircle size={20} aria-hidden="true" />
      {unread > 0 && (
        <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold leading-none text-text-on-brand tabular-nums">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
