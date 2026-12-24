'use client'

import Link from 'next/link'
import { Heart } from 'lucide-react'
import { useWishlist } from '@/context/wishlist'

export function WishlistLink() {
  const { count } = useWishlist()

  return (
    <Link
      href="/wishlist"
      className="relative p-1.5 hover:text-text-on-brand/70 dark:hover:text-foreground/70 transition-colors"
      aria-label="Обране"
      title="Обране"
    >
      <Heart size={20} />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-brand">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}