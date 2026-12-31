import Link from 'next/link'
import Image from 'next/image'
import { Star } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import { WishlistButton } from '@/components/wishlist-button'

interface ProductCardProps {
  product: {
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
}

export function ProductCard({ product }: ProductCardProps) {
  const hasDiscount =
    product.compare_at_price != null && product.compare_at_price > product.price
  const discountPct = hasDiscount
    ? Math.round((1 - product.price / product.compare_at_price!) * 100)
    : 0

  const outOfStock = product.stock_qty <= 0
  const rating = product.avg_rating ?? 0
  const firstImage = product.images?.[0] ?? null

  return (
    <article className="group relative flex h-full w-full flex-col rounded-xl border border-border/80 bg-card p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_10px_24px_-12px_rgba(47,54,64,0.18)]">
      <div className="absolute right-4 top-4 z-10">
        <WishlistButton productId={product.id} />
      </div>

      <Link href={`/products/${product.slug}`} prefetch={false} className="flex flex-1 flex-col">
        <div
          className={`relative mb-3 aspect-square overflow-hidden rounded-lg bg-muted/60 ${outOfStock ? 'opacity-65 grayscale' : ''}`}
        >
          {firstImage ? (
            <Image
              src={firstImage}
              alt={product.name}
              fill
              sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Немає фото
            </div>
          )}

          {discountPct >= 1 && (
            <span className="absolute left-2 top-2 rounded-md bg-discount-bg px-2 py-0.5 text-xs font-bold text-white tabular-nums shadow-xs">
              −{discountPct}%
            </span>
          )}
        </div>

        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate font-medium">
            {product.brand?.name ?? `Артикул ${product.sku}`}
          </span>
          {rating > 0 && (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-foreground tabular-nums">
              <Star size={12} className="fill-star text-star" aria-hidden="true" />
              {rating.toFixed(1)}
            </span>
          )}
        </div>

        <h3 className="mb-2.5 line-clamp-2 text-sm font-medium leading-snug text-foreground sm:text-[15px]">
          {product.name}
        </h3>

        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            className={`text-base font-bold tabular-nums sm:text-lg ${
              hasDiscount ? 'text-discount-bg' : 'text-foreground'
            }`}
          >
            {formatPrice(product.price, product.currency)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-muted-foreground line-through tabular-nums sm:text-sm">
              {formatPrice(product.compare_at_price!, product.currency)}
            </span>
          )}
        </div>

        {outOfStock && (
          <span className="mt-1.5 inline-flex w-fit items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            Немає в наявності
          </span>
        )}
      </Link>
    </article>
  )
}
