import Link from 'next/link'
import { formatPrice } from '@/lib/format'

interface ProductCardProps {
  product: {
    slug: string
    name: string
    price: number
    compare_at_price: number | null
    images: string[]
    stock_qty: number
    currency: string
    brand: { name: string }
  }
}

export function ProductCard({ product }: ProductCardProps) {
  const hasDiscount =
    product.compare_at_price && product.compare_at_price > product.price

  return (
    <Link
      href={`/products/${product.slug}`}
      className="group rounded-lg border bg-card p-3 transition-shadow hover:shadow-md"
    >
      <div className="relative mb-3 aspect-square overflow-hidden rounded-md bg-muted">
        {product.images[0] ? (
          <img
            src={product.images[0]}
            alt={product.name}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            Немає фото
          </div>
        )}

        {hasDiscount && (
          <span className="absolute left-2 top-2 rounded bg-red-500 px-2 py-0.5 text-xs font-semibold text-white">
            -{Math.round((1 - product.price / product.compare_at_price!) * 100)}%
          </span>
        )}
      </div>

      <p className="mb-1 text-xs text-muted-foreground">{product.brand.name}</p>
      <h3 className="mb-2 text-sm font-medium line-clamp-2">{product.name}</h3>

      <div className="flex items-center gap-2">
        <span className="font-semibold">
          {formatPrice(product.price, product.currency)}
        </span>
        {hasDiscount && (
          <span className="text-sm text-muted-foreground line-through">
            {formatPrice(product.compare_at_price!, product.currency)}
          </span>
        )}
      </div>

      <p className={`mt-1 text-xs ${product.stock_qty > 0 ? 'text-green-600' : 'text-red-500'}`}>
        {product.stock_qty > 0 ? 'В наявності' : 'Немає в наявності'}
      </p>
    </Link>
  )
}
