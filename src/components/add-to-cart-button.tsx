'use client'

import Link from 'next/link'
import { Minus, Plus, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/cart'
import { Button } from '@/components/ui/button'

interface AddToCartButtonProps {
  productId: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  sku?: string
  image: string | null
  stockQty: number
}

export function AddToCartButton({
  productId,
  slug,
  name,
  price,
  compareAtPrice,
  sku,
  image,
  stockQty,
}: AddToCartButtonProps) {
  const { state, addItem, updateQty, removeItem } = useCart()

  if (stockQty <= 0) {
    return <Button disabled size="lg" className="min-h-12">Немає в наявності</Button>
  }

  const inCart = state.items.find((i) => i.productId === productId)

  if (inCart) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex h-12 items-center rounded-lg border border-brand/60 bg-brand-light/25 px-0.5">
          <button
            type="button"
            aria-label="Зменшити кількість"
            onClick={() => {
              if (inCart.qty <= 1) removeItem(productId)
              else updateQty(productId, inCart.qty - 1)
            }}
            className="flex h-11 w-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-brand/30"
          >
            <Minus size={15} />
          </button>
          <span className="min-w-8 text-center text-sm font-semibold tabular-nums">
            {inCart.qty}
          </span>
          <button
            type="button"
            aria-label="Збільшити кількість"
            disabled={inCart.qty >= stockQty}
            onClick={() => updateQty(productId, inCart.qty + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-brand/30 disabled:pointer-events-none disabled:opacity-40"
          >
            <Plus size={15} />
          </button>
        </div>
        <Button
          size="lg"
          className="min-h-12 gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
          nativeButton={false}
          render={<Link href="/cart" />}
        >
          <ShoppingCart size={16} />
          В кошику ({inCart.qty})
        </Button>
      </div>
    )
  }

  return (
    <Button
      size="lg"
      className="min-h-12 gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
      onClick={() => {
        addItem({
          productId,
          slug,
          name,
          price,
          compareAtPrice: compareAtPrice ?? null,
          sku,
          image,
          qty: 1,
          maxQty: stockQty,
        })
      }}
    >
      <ShoppingCart size={16} />
      В кошик
    </Button>
  )
}
