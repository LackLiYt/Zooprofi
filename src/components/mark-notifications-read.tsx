'use client'

import { useEffect } from 'react'
import { NOTIFICATIONS_READ_EVENT } from '@/components/notifications-link'

export function MarkNotificationsRead() {
  useEffect(() => {
    let cancelled = false
    fetch('/api/notifications/unread', { method: 'POST' })
      .then((res) => {
        if (!cancelled && res.ok) {
          window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT))
        }
      })
      .catch(() => {
        /* ignore offline errors */
      })
    return () => {
      cancelled = true
    }
  }, [])

  return null
}
