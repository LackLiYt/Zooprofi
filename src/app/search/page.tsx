import Link from 'next/link'
import { getActiveProducts, getCategories, getBrands } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import { SearchFilters } from '@/components/search-filters'
import { SearchBar } from '@/components/search-bar'
import { Button } from '@/components/ui/button'
import type { Metadata } from 'next'

const PAGE_SIZE = 20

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
  title: 'Пошук товарів',
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams
  const q = params.q?.trim() ?? ''
  const categorySlug = params.category ?? ''
  const brandSlug = params.brand ?? ''
  const petType = params.pet_type ?? ''
  const page = Math.max(1, Math.min(10000, parseInt(params.page ?? '1', 10) || 1))

  const [result, categories, brands] = await Promise.all([
    getActiveProducts({
      search: q || undefined,
      categorySlug: categorySlug || undefined,
      brandSlug: brandSlug || undefined,
      petType: petType || undefined,
      page,
      limit: PAGE_SIZE,
    }),
    getCategories(),
    getBrands(),
  ])

  const totalPages = Math.max(1, Math.ceil(result.count / PAGE_SIZE))
  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams()
    if (q) sp.set('q', q)
    if (categorySlug) sp.set('category', categorySlug)
    if (brandSlug) sp.set('brand', brandSlug)
    if (petType) sp.set('pet_type', petType)
    if (targetPage > 1) sp.set('page', String(targetPage))
    const qs = sp.toString()
    return qs ? `/search?${qs}` : '/search'
  }

  const hasActiveFilters = Boolean(q || categorySlug || brandSlug || petType)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-8">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          {q ? `Пошук: «${q}»` : 'Пошук по каталогу'}
        </h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground tabular-nums">Знайдено: {result.count}</span>
          {hasActiveFilters && (
            <Link
              href="/search"
              className="font-medium text-amber-800 underline-offset-4 hover:underline"
            >
              Скинути фільтри
            </Link>
          )}
        </div>
      </div>

      <form action="/search" method="get" className="mb-5">
        {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
        {brandSlug && <input type="hidden" name="brand" value={brandSlug} />}
        {petType && <input type="hidden" name="pet_type" value={petType} />}
        <div className="flex gap-2">
          <SearchBar defaultValue={q} />
          <Button type="submit" className="min-h-11 shrink-0 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white">
            Знайти
          </Button>
        </div>
      </form>

      <SearchFilters categories={categories} brands={brands} />

      {result.products.length === 0 ? (
        <div className="rounded-xl border border-dashed py-10 text-center">
          <p className="text-muted-foreground">
            {result.count > 0 && page > totalPages
              ? 'Ця сторінка порожня.'
              : q
                ? `Нічого не знайдено за запитом «${q}».`
                : 'Нічого не знайдено.'}
          </p>
          {q && result.count === 0 && (
            <div className="mt-4">
              <Button variant="outline" nativeButton={false} render={<Link href="/search" />}>
                Скинути пошук
              </Button>
            </div>
          )}
          {result.count > 0 && page > totalPages && (
            <div className="mt-4">
              <Button variant="outline" nativeButton={false} render={<Link href={buildPageHref(totalPages)} />}>
                Перейти на останню сторінку ({totalPages})
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
            {result.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav aria-label="Сторінки пошуку" className="mt-8 flex items-center justify-center gap-3">
              {page > 1 && (
                <Button variant="outline" nativeButton={false} render={<Link href={buildPageHref(page - 1)} />}>
                  Назад
                </Button>
              )}
              <span className="text-sm text-muted-foreground">
                Сторінка {page} з {totalPages}
              </span>
              {page < totalPages && (
                <Button variant="outline" nativeButton={false} render={<Link href={buildPageHref(page + 1)} />}>
                  Вперед
                </Button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  )
}
