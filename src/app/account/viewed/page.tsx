import Link from 'next/link'
import Image from 'next/image'
import { getCurrentViewedProducts } from '@/lib/queries/viewed'
import { formatPrice } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AccountViewedPage() {
  const viewed = await getCurrentViewedProducts()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">Переглянуті товари</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Нещодавно переглянуті</CardTitle>
        </CardHeader>
        <CardContent>
          {viewed.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              Ви ще не переглядали товари
            </p>
          ) : (
            <div className="divide-y">
              {viewed.map(({ product, viewed_at }) => (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="flex items-center gap-3 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                    {product.images[0] ? (
                      <Image
                        src={product.images[0]}
                        alt={product.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{product.name}</p>
                    {viewed_at ? (
                      <p className="text-xs text-muted-foreground">
                        Переглянуто: {new Date(viewed_at).toLocaleDateString('uk-UA')}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Переглянуто нещодавно</p>
                    )}
                  </div>
                  <span className="shrink-0 text-sm font-semibold">
                    {formatPrice(product.price, product.currency)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}