'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import { useWishlist } from '@/context/wishlist'

export function WishlistLink() {
  const { count } = useWishlist()

  return (
    <Link
      href="/wishlist"
      className="relative flex h-11 w-11 items-center justify-center rounded-md hover:text-text-on-brand/70 transition-colors"
      aria-label="Обране"
      title="Обране"
    >
      <Heart size={20} />
      {count > 0 && (
        <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold leading-none text-text-on-brand tabular-nums">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}