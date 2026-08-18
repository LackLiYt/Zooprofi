'use client'

import { useEffect } from 'react'
import { VIEWED_COOKIE, VIEWED_MAX_AGE_SECONDS, pushViewedId } from '@/lib/viewed'

export function ProductViewTracker({ productId }: { productId: number }) {
  useEffect(() => {
    const existing =
      document.cookie
        .split('; ')
        .find((c) => c.startsWith(`${VIEWED_COOKIE}=`))
        ?.split('=')
        .slice(1)
        .join('=')

    const next = pushViewedId(existing ?? null, productId)
    document.cookie =
      `${VIEWED_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=${VIEWED_MAX_AGE_SECONDS}; samesite=lax`

    fetch('/api/viewed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId }),
      keepalive: true,
    }).catch(() => {})
  }, [productId])

  return null
}