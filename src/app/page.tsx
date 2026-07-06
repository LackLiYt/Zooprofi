import { getActiveProducts, getCategories } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import Link from 'next/link'

export default async function HomePage() {
  const [{ products }, categories] = await Promise.all([
    getActiveProducts({ limit: 12 }),
    getCategories(),
  ])

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <section className="mb-12">
        <h1 className="mb-2 text-3xl font-bold">Zooprofi</h1>
        <p className="text-lg text-muted-foreground">
          Товари для вашого улюбленця з доставкою по Україні
        </p>
      </section>

      <section className="mb-12">
        <h2 className="mb-4 text-xl font-semibold">Категорії</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="rounded-lg border bg-card p-4 text-center transition-shadow hover:shadow-md"
            >
              <span className="text-sm font-medium">{cat.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Популярні товари</h2>
          <Link href="/search" className="text-sm text-primary hover:underline">
            Всі товари
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </div>
  )
}
