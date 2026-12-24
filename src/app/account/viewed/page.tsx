import Link from 'next/link'
import Image from 'next/image'
import { getCurrentViewedProducts } from '@/lib/queries/viewed'
import { formatPrice } from '@/lib/format'

export default async function AccountViewedPage() {
  const viewed = await getCurrentViewedProducts()

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Переглянуті товари
        </h1>
        {viewed.length > 0 && (
          <span className="text-sm text-muted-foreground">Усього: {viewed.length}</span>
        )}
      </div>

      {viewed.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ви ще не переглядали товари
        </p>
      ) : (
        <div className="divide-y">
          {viewed.map(({ product, viewed_at }) => (
            <Link
              key={product.id}
              href={`/products/${product.slug}`}
              className="flex items-center gap-3.5 rounded-lg px-2 py-3 transition-colors hover:bg-muted/40"
            >
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                {product.images[0] ? (
                  <Image
                    src={product.images[0]}
                    alt={product.name}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
                <p className="text-xs text-muted-foreground">
                  {viewed_at
                    ? `Переглянуто: ${new Date(viewed_at).toLocaleDateString('uk-UA')}`
                    : 'Переглянуто нещодавно'}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-foreground">
                {formatPrice(product.price, product.currency)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
