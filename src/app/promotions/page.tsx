import { getActiveProducts } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import { ukPlural } from '@/lib/format'

export const revalidate = 300

export const metadata = {
  title: 'Акції',
  description: 'Товари зі знижкою — корми, іграшки та аксесуари для тварин в Україні.',
}

export default async function PromotionsPage() {
  const { products } = await getActiveProducts({ onSale: true, limit: 200 })

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="mb-2 text-2xl font-bold text-foreground md:text-3xl">Акції</h1>
      <p className="mb-8 text-base text-muted-foreground">
        {products.length > 0
          ? `Знижки на ${products.length} ${ukPlural(products.length, ['товар', 'товари', 'товарів'])} — вигідні ціни для ваших улюбленців.`
          : 'Зараз акцій немає. Загляньте пізніше.'}
      </p>

      {products.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  )
}
