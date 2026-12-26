import { notFound } from 'next/navigation'
import { getActiveProducts, getCategories, getActiveCategorySlugs } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import { PetIcon } from '@/components/pet-icon'
import { PET_CATEGORIES, getPetCategory, getPetByType } from '@/lib/pet-categories'
import Link from 'next/link'
import type { Metadata } from 'next'

export const revalidate = 300
const PAGE_SIZE = 24

export async function generateStaticParams() {
  const slugs = await getActiveCategorySlugs()
  return [...new Set([...PET_CATEGORIES.map((p) => p.slug), ...slugs])].map((slug) => ({ slug }))
}

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ category?: string; page?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const pet = getPetCategory(slug)
  if (pet) return { title: pet.title, description: `Корм, ласощі та інші ${pet.title.toLowerCase()}.` }
  const categories = await getCategories()
  const cat = categories.find((c) => c.slug === slug)
  if (!cat) return {}
  return {
    title: `${cat.name} — купити в Україні`,
    description: `Широкий вибір ${cat.name.toLowerCase()} для ваших улюбленців`,
  }
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const pet = getPetCategory(slug)
  const page = Math.max(1, Math.min(10000, parseInt(query.page ?? '1', 10) || 1))
  // Start both fetches together; products only depend on categories when a pet page filters by ?category=
  const needsSelected = Boolean(pet && typeof query.category === 'string')
  const categoriesPromise = getCategories(pet ? { petType: pet.petType } : undefined)
  const productsPromise = needsSelected
    ? null
    : getActiveProducts({
        ...(pet ? { petType: pet.petType } : { categorySlug: slug }),
        limit: PAGE_SIZE,
        page,
      })
  const categories = await categoriesPromise
  const cat = pet ? null : categories.find((c) => c.slug === slug)
  if (!pet && !cat) notFound()
  const selected =
    pet && typeof query.category === 'string'
      ? categories.find((c) => c.slug === query.category)
      : undefined
  const result = productsPromise
    ? await productsPromise
    : await getActiveProducts({
        petType: pet!.petType,
        categorySlug: selected?.slug,
        limit: PAGE_SIZE,
        page,
      })
  const totalPages = Math.max(1, Math.ceil(result.count / PAGE_SIZE))
  const isOutOfRange = result.count > 0 && page > totalPages

  const title = pet?.title ?? cat!.name
  const parentPet = cat ? getPetByType(cat.pet_type) : null
  const href = (p: number) => {
    const q = new URLSearchParams()
    if (selected) q.set('category', selected.slug)
    if (p > 1) q.set('page', String(p))
    return `/categories/${slug}${q.size ? '?' + q : ''}`
  }
  const chip =
    'rounded-full border px-4 py-2 text-sm font-medium transition-colors hover:border-brand hover:text-gray-950'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <nav aria-label="Навігація" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link href="/" className="hover:underline">Головна</Link>
        <span>/</span>
        {parentPet && (
          <>
            <Link href={`/categories/${parentPet.slug}`} className="hover:underline">
              {parentPet.label}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-foreground">{title}</span>
      </nav>
      <div className="mb-6 flex items-center gap-4">
        {pet && (
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand/15 text-gray-800">
            <PetIcon type={pet.petType} className="size-8" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold leading-tight text-gray-900 md:text-3xl">{title}</h1>
          {cat?.description && <p className="mt-1 text-base text-muted-foreground">{cat.description}</p>}
          <p className="mt-1 text-sm text-muted-foreground">Товарів: {result.count}</p>
        </div>
      </div>
      {pet && (
        <nav className="mb-7 flex flex-wrap gap-2" aria-label="Підкатегорії">
          <Link
            href={`/categories/${slug}`}
            className={`${chip} ${!selected ? 'border-brand bg-brand text-gray-900' : 'bg-white text-gray-700'}`}
            aria-current={!selected ? 'page' : undefined}
          >
            Усі товари
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/categories/${slug}?category=${encodeURIComponent(c.slug)}`}
              className={`${chip} ${selected?.id === c.id ? 'border-brand bg-brand text-gray-900' : 'bg-white text-gray-700'}`}
              aria-current={selected?.id === c.id ? 'page' : undefined}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      {result.products.length === 0 ? (
        <div className="rounded-xl border border-dashed py-12 text-center text-muted-foreground">
          {pet && (
            <div className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-muted">
              <PetIcon type={pet.petType} className="size-8" />
            </div>
          )}
          <h2 className="text-lg font-semibold text-foreground">
            {isOutOfRange ? 'Ця сторінка порожня' : 'Тут поки немає товарів'}
          </h2>
          <p className="mt-1 text-sm">
            {isOutOfRange
              ? `У цій категорії всього ${totalPages} стор.`
              : 'Асортимент цієї категорії ще наповнюється.'}
          </p>
          {isOutOfRange ? (
            <Link className="mt-4 inline-block text-sm font-medium underline" href={href(totalPages)}>
              Перейти на сторінку {totalPages}
            </Link>
          ) : (
            selected && (
              <Link className="mt-4 inline-block text-sm font-medium underline" href={`/categories/${slug}`}>
                Усі товари
              </Link>
            )
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
          {result.products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
      {!isOutOfRange && totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-4" aria-label="Сторінки товарів">
          {page > 1 && (
            <Link href={href(page - 1)} className="rounded-lg border px-4 py-2 text-sm">
              Назад
            </Link>
          )}
          <span className="text-sm text-muted-foreground">
            Сторінка {page} з {totalPages}
          </span>
          {page < totalPages && (
            <Link href={href(page + 1)} className="rounded-lg border px-4 py-2 text-sm">
              Далі
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}
