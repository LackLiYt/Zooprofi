'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ShoppingCart, Zap } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useWishlist } from '@/context/wishlist'
import { useCart } from '@/context/cart'
import { ProductCard } from '@/components/product-card'
import { Button } from '@/components/ui/button'

type WishProduct = {
  id: number
  slug: string
  name: string
  price: number
  compare_at_price: number | null
  images: string[]
  stock_qty: number
  currency: string
  brand: { name: string } | null
  sku: string
  avg_rating: number | null
}

export function WishlistView() {
  const { ids, hydrated } = useWishlist()
  const { addItem } = useCart()
  const router = useRouter()
  const [products, setProducts] = useState<WishProduct[] | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    if (!hydrated) return
    let cancelled = false

    async function load() {
      if (ids.length === 0) {
        setProducts([])
        return
      }

      const supabase = createClient()

      const { data } = await supabase
        .from('products')
        .select(
          'id, sku, name, slug, price, compare_at_price, currency, stock_qty, images, is_active, brand:brands(name)'
        )
        .in('id', ids)
        .eq('is_active', true)

      if (cancelled) return
      const rows = ((data ?? []) as unknown as WishProduct[]).map((p) => ({
        ...p,
        images: Array.isArray(p.images) ? p.images : [],
        avg_rating: null as number | null,
      }))

      if (rows.length > 0) {
        const { data: ratings } = await supabase
          .from('reviews')
          .select('product_id, rating')
          .eq('is_approved', true)
          .in(
            'product_id',
            rows.map((r) => r.id)
          )

        const sums = new Map<number, { sum: number; n: number }>()
        for (const r of ratings ?? []) {
          const acc = sums.get(r.product_id) ?? { sum: 0, n: 0 }
          acc.sum += r.rating
          acc.n += 1
          sums.set(r.product_id, acc)
        }
        for (const p of rows) {
          const acc = sums.get(p.id)
          p.avg_rating = acc && acc.n > 0 ? acc.sum / acc.n : null
        }
      }

      if (cancelled) return
      const order = new Map(ids.map((id, i) => [id, i]))
      rows.sort((a, b) => {
        const avail = (a.stock_qty > 0 ? 0 : 1) - (b.stock_qty > 0 ? 0 : 1)
        return avail !== 0 ? avail : (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)
      })
      setProducts(rows)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [ids, hydrated])

  function addToCart(p: WishProduct, buyNow = false) {
    setBusyId(p.id)
    addItem({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      price: p.price,
      compareAtPrice: p.compare_at_price,
      sku: p.sku,
      image: p.images?.[0] ?? null,
      qty: 1,
      maxQty: p.stock_qty,
    })
    if (buyNow) {
      router.push('/checkout')
    } else {
      setBusyId(null)
    }
  }

  if (!hydrated || products === null) {
    return <p className="text-sm text-muted-foreground">Завантаження...</p>
  }

  if (products.length === 0) {
    return (
      <div className="py-10 text-center">
        <p className="mb-4 text-base text-muted-foreground">
          В обраному поки що порожньо
        </p>
        <Button nativeButton={false} render={<Link href="/search" />}>
          До каталогу
        </Button>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <div key={p.id} className="flex flex-col">
          <ProductCard product={p} />
          <div className="mt-2 flex flex-col gap-2">
            <Button
              variant="outline"
              disabled={p.stock_qty <= 0 || busyId === p.id}
              onClick={() => addToCart(p)}
              className="gap-1.5"
            >
              <ShoppingCart size={14} />
              В кошик
            </Button>
            <Button
              disabled={p.stock_qty <= 0 || busyId === p.id}
              onClick={() => addToCart(p, true)}
              className="gap-1.5"
            >
              <Zap size={14} />
              Купити в 1 клік
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
