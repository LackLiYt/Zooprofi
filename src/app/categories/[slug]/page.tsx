import { notFound } from 'next/navigation'
import { getActiveProducts, getCategories, getActiveCategorySlugs } from '@/lib/queries/products'
import { ProductCard } from '@/components/product-card'
import Link from 'next/link'
import type { Metadata } from 'next'

export const revalidate = 300

export async function generateStaticParams() {
  const slugs = await getActiveCategorySlugs()
  return slugs.map((slug) => ({ slug }))
}

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const categories = await getCategories()
  const cat = categories.find((c) => c.slug === slug)
  if (!cat) return {}

  return {
    title: `${cat.name} — купити в Україні | Zooprofi`,
    description: `Широкий вибір ${cat.name.toLowerCase()} для ваших улюбленців`,
  }
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params
  const categories = await getCategories()
  const cat = categories.find((c) => c.slug === slug)
  if (!cat) notFound()

  const { products } = await getActiveProducts({ categorySlug: slug })

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6">
        <Link href="/" className="text-base text-muted-foreground hover:underline">
          Головна
        </Link>
        <span className="mx-2 text-muted-foreground">/</span>
        <span className="text-base">{cat.name}</span>
      </div>

      <h1 className="mb-2 text-3xl font-bold">{cat.name}</h1>
      {cat.description && (
        <p className="mb-8 text-base text-muted-foreground">{cat.description}</p>
      )}

      {products.length === 0 ? (
        <p className="text-muted-foreground">В цій категорії поки немає товарів.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  )
}
