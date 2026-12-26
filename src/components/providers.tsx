'use client'

import { CartProvider } from '@/context/cart'
import { WishlistProvider } from '@/context/wishlist'
import { PwaRegister } from '@/components/pwa-register'
import type { ReactNode } from 'react'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WishlistProvider>
      <CartProvider>
        {children}
        <PwaRegister />
      </CartProvider>
    </WishlistProvider>
  )
}