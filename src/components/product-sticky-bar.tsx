'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Minus, Plus, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/cart'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'

// Must match the id on the main CTA wrapper in src/app/products/[slug]/page.tsx
const PRODUCT_CTA_ID = 'product-main-cta'

interface ProductStickyBarProps {
  productId: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  currency?: string
  sku?: string
  image: string | null
  stockQty: number
}

export function ProductStickyBar({
  productId,
  slug,
  name,
  price,
  compareAtPrice,
  currency = 'UAH',
  sku,
  image,
  stockQty,
}: ProductStickyBarProps) {
  const { state, addItem, updateQty, removeItem } = useCart()
  const router = useRouter()
  const [show, setShow] = useState(false)

  // Visible only while the main CTA block is outside the viewport
  useEffect(() => {
    const target = document.getElementById(PRODUCT_CTA_ID)
    if (!target) return
    const observer = new IntersectionObserver(
      ([entry]) => setShow(!entry.isIntersecting),
      { threshold: 0 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  if (!show) return null

  const hasDiscount = compareAtPrice != null && compareAtPrice > price
  const outOfStock = stockQty <= 0
  const inCart = state.items.find((i) => i.productId === productId)

  const addPayload = {
    productId,
    slug,
    name,
    price,
    compareAtPrice: compareAtPrice ?? null,
    sku,
    image,
    qty: 1,
    maxQty: stockQty,
  }

  return (
    <div
      role="region"
      aria-label="Швидка покупка"
      className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 rounded-2xl border bg-card/95 shadow-[0_8px_24px_rgba(47,54,64,0.12)] backdrop-blur md:inset-x-0 md:bottom-0 md:rounded-none md:border-x-0 md:border-b-0 md:pb-[env(safe-area-inset-bottom)] md:shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden"
    >
      <div className="mx-auto max-w-7xl px-4 py-2.5">
        <div className="mb-2 flex items-baseline gap-2">
          <span className="text-lg font-bold leading-none text-foreground">
            {formatPrice(price, currency)}
          </span>
          {hasDiscount && (
            <span className="text-sm text-muted-foreground line-through">
              {formatPrice(compareAtPrice!, currency)}
            </span>
          )}
        </div>

        {outOfStock ? (
          <Button size="lg" className="min-h-12 w-full" disabled>
            Немає в наявності
          </Button>
        ) : inCart ? (
          <div className="flex items-center gap-2">
            <div className="inline-flex h-12 shrink-0 items-center rounded-lg border border-brand/60 bg-brand-light/25 px-0.5">
              <button
                type="button"
                aria-label="Зменшити кількість"
                onClick={() => {
                  if (inCart.qty <= 1) removeItem(productId)
                  else updateQty(productId, inCart.qty - 1)
                }}
                className="flex h-11 w-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-brand/30"
              >
                <Minus size={16} />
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
                <Plus size={16} />
              </button>
            </div>
            <Button
              size="lg"
              className="min-h-12 min-w-0 flex-1 gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
              nativeButton={false}
              render={<Link href="/cart" />}
            >
              <ShoppingCart size={16} />
              <span className="truncate">В кошику ({inCart.qty})</span>
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              size="lg"
              className="min-h-12 min-w-0 flex-1 gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
              onClick={() => addItem(addPayload)}
            >
              <ShoppingCart size={16} />
              В кошик
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="min-h-12 shrink-0"
              onClick={() => {
                addItem(addPayload)
                router.push('/checkout')
              }}
            >
              Купити зараз
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
