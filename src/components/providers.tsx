'use client'

import { CartProvider } from '@/context/cart'
import { WishlistProvider } from '@/context/wishlist'
import type { ReactNode } from 'react'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WishlistProvider>
      <CartProvider>{children}</CartProvider>
    </WishlistProvider>
  )
}