'use client'

import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/cart'

export function CartButton() {
  const { totalItems } = useCart()

  return (
    <Link
      href="/cart"
      className="relative p-1.5 hover:text-text-on-brand/70 dark:hover:text-foreground/70 transition-colors"
      aria-label="Кошик"
      title="Кошик"
    >
      <ShoppingCart size={20} />
      {totalItems > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-brand">
          {totalItems > 99 ? '99+' : totalItems}
        </span>
      )}
    </Link>
  )
}