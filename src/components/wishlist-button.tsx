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
      className="group/wish flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-xs ring-1 ring-black/8 backdrop-blur-xs transition-all hover:scale-105 hover:bg-white sm:h-10 sm:w-10"
    >
      <Heart
        size={16}
        className={cn(
          'transition-colors duration-150 group-hover/wish:text-rose-500',
          active ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground'
        )}
      />
    </button>
  )
}
