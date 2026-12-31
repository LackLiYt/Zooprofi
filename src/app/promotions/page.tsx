import Link from 'next/link'
import { getActiveProducts } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import { Button } from '@/components/ui/button'
import { ukPlural } from '@/lib/format'

export const revalidate = 300

export const metadata = {
  title: 'Акції',
  description: 'Товари зі знижкою — корми, іграшки та аксесуари для тварин в Україні.',
}

export default async function PromotionsPage() {
  const { products } = await getActiveProducts({ onSale: true, limit: 200 })

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-10">
      <nav aria-label="Навігація" className="mb-5 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground hover:underline">
          Головна
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">Акції</span>
      </nav>

      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">Акції</h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            {products.length > 0
              ? `Знижки на ${products.length} ${ukPlural(products.length, ['товар', 'товари', 'товарів'])} — вигідні ціни для ваших улюбленців.`
              : 'Зараз акцій немає. Загляньте пізніше.'}
          </p>
        </div>
      </div>

      {products.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed py-12 text-center">
          <p className="text-muted-foreground">Нові акційні пропозиції з’являться вже скоро.</p>
          <div className="mt-4">
            <Button variant="outline" nativeButton={false} render={<Link href="/search" />}>
              Переглянути весь каталог
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
