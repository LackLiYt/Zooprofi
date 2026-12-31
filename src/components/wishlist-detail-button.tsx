'use client'

import { Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWishlist } from '@/context/wishlist'

export function WishlistDetailButton({ productId }: { productId: number }) {
  const { isFavorite, toggle } = useWishlist()
  const active = isFavorite(productId)

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => toggle(productId)}
      className={cn(
        'group flex min-h-12 items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors',
        active
          ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100/80'
          : 'border-input bg-background text-foreground hover:bg-muted'
      )}
    >
      <Heart
        size={16}
        className={cn(
          'transition-all duration-150 group-hover:scale-110 group-hover:text-rose-500',
          active ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground'
        )}
      />
      {active ? 'В обраному' : 'В обране'}
    </button>
  )
}
