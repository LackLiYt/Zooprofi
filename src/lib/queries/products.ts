import { createPublicClient } from '@/lib/supabase/server'

export async function getActiveProducts(options?: {
  categorySlug?: string
  brandSlug?: string
  search?: string
  petType?: string
  onSale?: boolean
  limit?: number
  page?: number
}) {
  const supabase = createPublicClient()
  const limit = options?.limit ?? 20
  const page = options?.page ?? 1

  const categoryJoin = (options?.categorySlug || options?.petType) ? 'categories!inner' : 'categories'
  const brandJoin = options?.brandSlug ? 'brands!inner' : 'brands'
  let query = supabase
    .from('products')
    .select(`
      id, sku, name, slug, price, compare_at_price, currency,
      stock_qty, images, attributes, created_at,
      category:${categoryJoin}(id, name, slug, pet_type),
      brand:${brandJoin}(id, name, slug)
    `, { count: 'exact' })
    .eq('is_active', true)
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

  if (options?.search) {
    query = query.or(
      `name.ilike.%${options.search}%,description.ilike.%${options.search}%`
    )
  }

  if (options?.onSale) {
    query = query.not('compare_at_price', 'is', null).gt('compare_at_price', 0)
  }

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count } = await query
    .range(from, to)
    .returns<ProductRow[]>()

  const products = (data ?? []).map(p => ({ ...p, images: p.images ?? [] })).filter(
    (p) =>
      !options?.onSale ||
      (p.compare_at_price != null && p.compare_at_price > p.price)
  )

  products.sort((a, b) => (a.stock_qty > 0 ? 0 : 1) - (b.stock_qty > 0 ? 0 : 1))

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

export async function getProductBySlug(slug: string) {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('products')
    .select(`
      id, sku, name, slug, description, price, compare_at_price, currency,
      stock_qty, attributes, images, is_active, source, updated_at,
      category:categories(id, name, slug, pet_type),
      brand:brands(id, name, slug, logo_url),
      reviews:reviews(id, rating, comment, is_edited, created_at, author_name, user_id)
    `)
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  if (!data) return null

  const product = data as unknown as ProductDetailRow

  if (product.reviews.length > 0) {
    const userIds = product.reviews.map((r) => r.user_id)
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', userIds)

    const nameById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]))
    for (const r of product.reviews) {
      r.user = { full_name: nameById.get(r.user_id) ?? null }
    }
  }

  return product
}

export async function getCategories(options?: { petType?: string }) {
  const supabase = createPublicClient()

  let query = supabase
    .from('categories')
    .select('id, name, slug, description, pet_type, image_url, parent_id')
    .eq('is_active', true)
    .order('name')

  if (options?.petType) {
    query = query.eq('pet_type', options.petType)
  }

  const { data } = await query
  return data ?? []
}

export async function getBrands() {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('brands')
    .select('id, name, slug, logo_url')
    .eq('is_active', true)
    .order('name')

  return data ?? []
}

export async function getActiveProductSlugs(): Promise<string[]> {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('products')
    .select('slug')
    .eq('is_active', true)

  return (data ?? []).map((p) => p.slug)
}

export async function getActiveCategorySlugs(): Promise<string[]> {
  const supabase = createPublicClient()

  const { data } = await supabase
    .from('categories')
    .select('slug')
    .eq('is_active', true)

  return (data ?? []).map((c) => c.slug)
}

interface ProductRow {
  id: number
  sku: string
  name: string
  slug: string
  price: number
  compare_at_price: number | null
  currency: string
  stock_qty: number
  images: string[]
  attributes: Record<string, string> | null
  created_at: string
  category: { id: number; name: string; slug: string; pet_type: string | null } | null
  brand: { id: number; name: string; slug: string } | null
  avg_rating: number | null
}

interface ProductDetailRow extends Omit<ProductRow, 'category' | 'brand'> {
  description: string | null
  source: string
  updated_at: string
  category: { id: number; name: string; slug: string; pet_type: string | null } | null
  brand: { id: number; name: string; slug: string; logo_url: string | null } | null
  reviews: {
    id: number
    rating: number
    comment: string | null
    is_edited: boolean
    created_at: string
    author_name: string | null
    user_id?: string
    user: { full_name: string | null }
  }[]
}
