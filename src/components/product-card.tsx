import Link from 'next/link'
import Image from 'next/image'
import { formatPrice } from '@/lib/format'
import { WishlistButton } from '@/components/wishlist-button'

interface ProductCardProps {
  priority?: boolean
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

export function ProductCard({ product, priority }: ProductCardProps) {
  const hasDiscount =
    product.compare_at_price != null && product.compare_at_price > product.price
  const discountPct = hasDiscount
    ? Math.round((1 - product.price / product.compare_at_price!) * 100)
    : 0

  const outOfStock = product.stock_qty <= 0
  const articleId = product.sku
  const rating = product.avg_rating ?? 0
  const firstImage = product.images?.[0] ?? null

  return (
    <article
      className={`group relative flex h-full w-full flex-col rounded-lg border bg-card p-3 transition-shadow hover:shadow-md ${outOfStock ? 'opacity-70' : ''}`}
    >
      <div className="absolute right-5 top-5 z-10">
        <WishlistButton productId={product.id} />
      </div>

      <Link href={`/products/${product.slug}`} prefetch={false} className="flex flex-1 flex-col">
        <div
          className={`relative mb-2 aspect-square overflow-hidden rounded-md bg-muted ${outOfStock ? 'grayscale' : ''}`}
        >
          {firstImage ? (
            <Image
              src={firstImage}
              alt={product.name}
              fill
              preload={priority}
              fetchPriority={priority ? 'high' : undefined}
              sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
              className="object-cover transition-transform group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              Немає фото
            </div>
          )}

          {discountPct >= 1 && (
            <span className="absolute left-2 top-2 rounded bg-brand px-2 py-0.5 text-sm font-semibold text-text-on-brand">
              -{discountPct}%
            </span>
          )}
        </div>

        <p className="mb-1 text-xs text-muted-foreground">Артикул {articleId}</p>

        <div className="mb-1.5 flex items-center gap-0.5">
          {Array.from({ length: 5 }).map((_, j) => (
            <svg
              key={j}
              xmlns="http://www.w3.org/2000/svg"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill={j < Math.floor(rating) ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              className={j < Math.floor(rating) ? 'text-star' : 'text-muted-foreground/40'}
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          ))}
        </div>

        <h3 className="mb-2 text-base font-medium leading-snug line-clamp-2 text-foreground">
          {product.name}
        </h3>

        <div className="mt-auto flex items-center gap-2">
          <span className="text-lg font-bold text-foreground">
            {formatPrice(product.price, product.currency)}
          </span>
          {hasDiscount && (
            <span className="text-sm text-muted-foreground line-through">
              {formatPrice(product.compare_at_price!, product.currency)}
            </span>
          )}
        </div>

        {outOfStock && (
          <p className="mt-1 text-sm font-semibold text-destructive">
            Немає в наявності
          </p>
        )}
      </Link>
    </article>
  )
}
