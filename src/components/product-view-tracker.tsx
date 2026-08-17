'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

export function ProductViewTracker({ productId }: { productId: number }) {
  useEffect(() => {
    let cancelled = false
    const supabase = createClient()

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (cancelled || !user) return
      supabase
        .from('product_views')
        .upsert(
          { user_id: user.id, product_id: productId },
          { onConflict: 'user_id,product_id' }
        )
    })

    return () => {
      cancelled = true
    }
  }, [productId])

  return null
}