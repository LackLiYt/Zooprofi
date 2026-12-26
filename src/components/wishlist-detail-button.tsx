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
          ? 'border-sky-300 bg-sky-100 text-sky-700 hover:bg-sky-200/70 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-400 dark:hover:bg-sky-500/20'
          : 'border-input bg-background text-foreground hover:bg-muted'
      )}
    >
      <Heart
        size={16}
        className={cn(
          'transition-all duration-150 group-hover:scale-110',
          active ? 'fill-sky-500 text-sky-500' : 'text-muted-foreground'
        )}
      />
      {active ? 'Товар додано в обране' : 'Додати в обране'}
    </button>
  )
}
