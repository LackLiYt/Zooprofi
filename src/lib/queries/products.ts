import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server'

/**
 * Strips PostgREST logic-tree syntax characters (`,`, `(`, `)`, `*`, `\`) and
 * escapes SQL LIKE wildcards (`%`, `_`) so arbitrary search queries cannot inject
 * filter predicates or crash PostgREST's `.or()` parser.
 */
export function sanitizePostgrestSearch(raw: string): string {
  return raw
    .trim()
    .slice(0, 120)
    .replace(/[,()*\\]/g, ' ')
    .replace(/[%_]/g, (ch) => `\\${ch}`)
    .replace(/\s+/g, ' ')
    .trim()
}

async function getActiveProductsUncached(options?: {
  categorySlug?: string
  brandSlug?: string
  search?: string
  petType?: string
  onSale?: boolean
  limit?: number
  page?: number
}) {
  const supabase = createPublicClient()
  const limit = Math.max(1, Math.min(200, Math.trunc(options?.limit ?? 20)))
  const page = Math.max(1, Math.min(10000, Math.trunc(options?.page ?? 1)))

  const categoryJoin =
    options?.categorySlug || options?.petType ? 'categories!inner' : 'categories'
  const brandJoin = options?.brandSlug ? 'brands!inner' : 'brands'

  let query = supabase
    .from('products')
    .select(
      `
      id, sku, name, slug, price, compare_at_price, currency,
      stock_qty, images, attributes, created_at,
      category:${categoryJoin}(id, name, slug, pet_type),
      brand:${brandJoin}(id, name, slug)
    `,
      { count: 'exact' }
    )
    .eq('is_active', true)
    .order('is_in_stock', { ascending: false })
    .order('created_at', { ascending: false })

  if (options?.categorySlug) {
    query = query.eq('category.slug', options.categorySlug)
  }

  if (options?.brandSlug) {
    query = query.eq('brand.slug', options.brandSlug)
  }

  if (options?.petType) {
    query = query.eq('category.pet_type', options.petType)
  }

  const rawSearch = options?.search?.trim() ?? ''
  const from = (page - 1) * limit
  const to = from + limit - 1

  let data: ProductRow[] | null = null
  let count: number | null = null
  let error: { message: string } | null = null

  if (rawSearch.length > 0) {
    const rpcRes = await supabase.rpc('search_products', {
      p_query: rawSearch.slice(0, 120),
      p_category_slug: options?.categorySlug ?? null,
      p_brand_slug: options?.brandSlug ?? null,
      p_pet_type: options?.petType ?? null,
      p_on_sale: Boolean(options?.onSale),
      p_limit: limit,
      p_offset: from,
    })

    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      const rows = rpcRes.data as Array<{ id: number; total_count: number }>
      if (rows.length === 0) {
        return { products: [], count: 0 }
      }
      const orderedIds = rows.map((r) => Number(r.id))
      count = Number(rows[0].total_count ?? rows.length)

      const hydrated = await supabase
        .from('products')
        .select(
          `
          id, sku, name, slug, price, compare_at_price, currency,
          stock_qty, images, attributes, created_at,
          category:categories(id, name, slug, pet_type),
          brand:brands(id, name, slug)
        `
        )
        .eq('is_active', true)
        .in('id', orderedIds)
        .returns<ProductRow[]>()

      error = hydrated.error
      if (hydrated.data) {
        const byId = new Map(hydrated.data.map((p) => [p.id, p]))
        data = orderedIds
          .map((id) => byId.get(id))
          .filter((p): p is ProductRow => Boolean(p))
      }
    } else {
      // Fallback to sanitized PostgREST ILIKE if RPC is unavailable
      const clean = sanitizePostgrestSearch(rawSearch)
      if (clean.length > 0) {
        query = query.or(`name.ilike.%${clean}%,description.ilike.%${clean}%,sku.ilike.%${clean}%`)
      }
      if (options?.onSale) {
        query = query.eq('is_on_sale', true)
      }
      const res = await query.range(from, to).returns<ProductRow[]>()
      data = res.data
      count = res.count
      error = res.error
    }
  } else {
    if (options?.onSale) {
      query = query.eq('is_on_sale', true)
    }
    const res = await query.range(from, to).returns<ProductRow[]>()
    data = res.data
    count = res.count
    error = res.error
  }

  if (error) {
    console.error('getActiveProducts error:', error.message)
    return { products: [], count: 0 }
  }

  const products = (data ?? []).map((p) => ({ ...p, images: p.images ?? [] }))

  if (products.length > 0) {
    const ids = products.map((p) => p.id)
    const { data: ratings } = await supabase
      .from('reviews')
      .select('product_id, rating')
      .eq('is_approved', true)
      .in('product_id', ids)

    const sums = new Map<number, { sum: number; n: number }>()
    for (const r of ratings ?? []) {
      const acc = sums.get(r.product_id) ?? { sum: 0, n: 0 }
      acc.sum += r.rating
      acc.n += 1
      sums.set(r.product_id, acc)
    }

    for (const p of products) {
      const acc = sums.get(p.id)
      p.avg_rating = acc && acc.n > 0 ? acc.sum / acc.n : null
    }
  }

  return { products, count: count ?? 0 }
}

// shortcut: 60s cache bounds price/stock staleness in listings; skip caching arbitrary free-text search keys to avoid unbounded cache growth.
const getActiveProductsCached = unstable_cache(getActiveProductsUncached, ['active-products'], {
  revalidate: 60,
  tags: ['products'],
})

export async function getActiveProducts(options?: {
  categorySlug?: string
  brandSlug?: string
  search?: string
  petType?: string
  onSale?: boolean
  limit?: number
  page?: number
}) {
  if (options?.search?.trim()) {
    return getActiveProductsUncached(options)
  }
  return getActiveProductsCached(options)
}

export const getProductBySlug = cache(async (slug: string) => {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('products')
    .select(`
      id, sku, name, slug, description, price, compare_at_price, currency,
      stock_qty, attributes, images, is_active, source, updated_at,
      category:categories(id, name, slug, pet_type),
      brand:brands(id, name, slug, logo_url),
      reviews:reviews(id, rating, comment, pros, cons, is_verified_purchase, admin_reply, admin_reply_at, is_edited, created_at, author_name)
    `)
    .eq('slug', slug)
    .eq('is_active', true)
    .order('created_at', { ascending: false, referencedTable: 'reviews' })
    .single()

  if (!data) return null

  const raw = data as unknown as ProductDetailRow
  return {
    ...raw,
    images: Array.isArray(raw.images) ? raw.images : [],
    reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
  }
})

// shortcut: 5-min cache, revalidateTag('categories'/'brands') from admin on demand if stale lists ever hurt; category edits appear within 5 min otherwise.
const getCategoriesCached = unstable_cache(
  async (petType?: string) => {
    const supabase = createPublicClient()

    let query = supabase
      .from('categories')
      .select('id, name, slug, description, pet_type, image_url, parent_id')
      .eq('is_active', true)
      .order('name')

    if (petType) {
      query = query.eq('pet_type', petType)
    }

    const { data } = await query
    return data ?? []
  },
  ['categories'],
  { revalidate: 300, tags: ['categories'] }
)

export async function getCategories(options?: { petType?: string }) {
  return getCategoriesCached(options?.petType)
}

const getBrandsCached = unstable_cache(
  async () => {
    const supabase = createPublicClient()

    const { data } = await supabase
      .from('brands')
      .select('id, name, slug, logo_url')
      .eq('is_active', true)
      .order('name')

    return data ?? []
  },
  ['brands'],
  { revalidate: 300, tags: ['brands'] }
)

export async function getBrands() {
  return getBrandsCached()
}

export async function getActiveProductSlugs(): Promise<string[]> {
  const supabase = createPublicClient()
  const slugs: string[] = []
  let from = 0
  const pageSize = 1000

  while (true) {
    const { data } = await supabase
      .from('products')
      .select('slug')
      .eq('is_active', true)
      .range(from, from + pageSize - 1)
    if (!data || data.length === 0) break
    for (const row of data) slugs.push(row.slug)
    if (data.length < pageSize) break
    from += pageSize
  }

  return slugs
}

export async function getActiveCategorySlugs(): Promise<string[]> {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('categories')
    .select('slug')
    .eq('is_active', true)

  return (data ?? []).map((c) => c.slug)
}

export interface ProductRow {
  id: number
  sku: string
  name: string
  slug: string
  price: number
  compare_at_price: number | null
  currency: string
  stock_qty: number
  images: string[]
  attributes: Record<string, unknown> | null
  created_at: string
  category: { id: number; name: string; slug: string; pet_type: string | null } | null
  brand: { id: number; name: string; slug: string } | null
  avg_rating: number | null
}

export interface ProductPublicReview {
  id: number
  rating: number
  comment: string | null
  pros?: string | null
  cons?: string | null
  is_verified_purchase?: boolean
  admin_reply?: string | null
  admin_reply_at?: string | null
  is_edited: boolean
  created_at: string
  author_name: string | null
}

export interface ProductDetailRow extends Omit<ProductRow, 'category' | 'brand'> {
  description: string | null
  source: string
  updated_at: string
  category: { id: number; name: string; slug: string; pet_type: string | null } | null
  brand: { id: number; name: string; slug: string; logo_url: string | null } | null
  reviews: ProductPublicReview[]
}
