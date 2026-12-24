import type { MetadataRoute } from 'next'
import { createPublicClient } from '@/lib/supabase/server'
import { PET_CATEGORIES } from '@/lib/pet-categories'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/+$/, '')
  const supabase = createPublicClient()

  const { data: categories } = await supabase
    .from('categories')
    .select('slug, updated_at')
    .eq('is_active', true)

  const products: Array<{ slug: string; updated_at: string }> = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data } = await supabase
      .from('products')
      .select('slug, updated_at')
      .eq('is_active', true)
      .range(from, from + pageSize - 1)
    if (!data || data.length === 0) break
    products.push(...data)
    if (data.length < pageSize) break
    from += pageSize
  }

  const seenCategorySlugs = new Set<string>()
  const petCategoryUrls = PET_CATEGORIES.map((pet) => {
    seenCategorySlugs.add(pet.slug)
    return {
      url: `${baseUrl}/categories/${pet.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    }
  })

  const categoryUrls = (categories ?? [])
    .filter((cat) => !seenCategorySlugs.has(cat.slug))
    .map((cat) => ({
      url: `${baseUrl}/categories/${cat.slug}`,
      lastModified: new Date(cat.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))

  const productUrls = products.map((prod) => ({
    url: `${baseUrl}/products/${prod.slug}`,
    lastModified: new Date(prod.updated_at),
    changeFrequency: 'daily' as const,
    priority: 1.0,
  }))

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/promotions`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...petCategoryUrls,
    ...categoryUrls,
    ...productUrls,
  ]
}
