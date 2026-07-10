import { getActiveProducts, getCategories, getBrands } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import { SearchFilters } from '@/components/search-filters'
import type { Metadata } from 'next'

interface Props {
  searchParams: Promise<{
    q?: string
    category?: string
    brand?: string
    pet_type?: string
    page?: string
  }>
}

export const metadata: Metadata = {
  title: 'Пошук товарів | Zooprofi',
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams
  const q = params.q ?? ''
  const categorySlug = params.category ?? ''
  const brandSlug = params.brand ?? ''
  const petType = params.pet_type ?? ''
  const page = Number(params.page) || 1

  const [result, categories, brands] = await Promise.all([
    getActiveProducts({
      search: q || undefined,
      categorySlug: categorySlug || undefined,
      brandSlug: brandSlug || undefined,
      petType: petType || undefined,
      page,
      limit: 20,
    }),
    getCategories(),
    getBrands(),
  ])

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <form className="mb-8">
        <div className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Пошук товарів..."
            className="flex-1 rounded-md border px-4 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-6 py-2 text-sm font-medium text-primary-foreground"
          >
            Знайти
          </button>
        </div>
      </form>

      <SearchFilters categories={categories} brands={brands} />

      {q && (
        <p className="mb-4 text-muted-foreground">
          Результати за запитом &quot;{q}&quot;: {result.count}
        </p>
      )}

      {result.products.length === 0 ? (
        <p className="text-muted-foreground">Нічого не знайдено.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {result.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {result.count > 20 && (
            <div className="mt-8 flex justify-center gap-2">
              {page > 1 && (
                <a
                  href={`/search?${new URLSearchParams({ ...(q && { q }), ...(categorySlug && { category: categorySlug }), page: String(page - 1) }).toString()}`}
                  className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
                >
                  Назад
                </a>
              )}
              <a
                href={`/search?${new URLSearchParams({ ...(q && { q }), ...(categorySlug && { category: categorySlug }), page: String(page + 1) }).toString()}`}
                className="rounded-md border px-4 py-2 text-sm hover:bg-muted"
              >
                Вперед
              </a>
            </div>
          )}
        </>
      )}
    </div>
  )
}
