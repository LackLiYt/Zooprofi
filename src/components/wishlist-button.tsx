'use client'

import { Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWishlist } from '@/context/wishlist'

export function WishlistButton({ productId }: { productId: number }) {
  const { isFavorite, toggle } = useWishlist()
  const active = isFavorite(productId)

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? 'Прибрати з обраного' : 'Додати в обране'}
      title={active ? 'Прибрати з обраного' : 'Додати в обране'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        toggle(productId)
      }}
      className="group/wish flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm transition-colors hover:bg-white"
    >
      <Heart
        size={16}
        className={cn(
          'transition-all duration-150 group-hover/wish:scale-110',
          active
            ? 'fill-red-500 text-red-500'
            : 'text-gray-500 group-hover/wish:text-pink-500'
        )}
      />
    </button>
  )
}
