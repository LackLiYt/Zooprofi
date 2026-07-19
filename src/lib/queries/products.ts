import { createClient } from '@/lib/supabase/server'

export async function getActiveProducts(options?: {
  categorySlug?: string
  brandSlug?: string
  search?: string
  petType?: string
  limit?: number
  page?: number
}) {
  const supabase = await createClient()
  const limit = options?.limit ?? 20
  const page = options?.page ?? 1

  let query = supabase
    .from('products')
    .select(`
      id, sku, name, slug, price, compare_at_price, currency,
      stock_qty, images, attributes, created_at,
      category:categories!inner(id, name, slug, pet_type),
      brand:brands!inner(id, name, slug),
      avg_rating:reviews(rating.avg())
    `)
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

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count } = await query
    .range(from, to)
    .returns<ProductRow[]>()

  return { products: data ?? [], count: count ?? 0 }
}

export async function getProductBySlug(slug: string) {
  const supabase = await createClient()

  const { data } = await supabase
    .from('products')
    .select(`
      id, sku, name, slug, description, price, compare_at_price, currency,
      stock_qty, attributes, images, is_active, source, updated_at,
      category:categories(id, name, slug, pet_type),
      brand:brands(id, name, slug, logo_url),
      reviews:reviews(id, rating, comment, created_at,
        user:profiles(full_name)
      )
    `)
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  return data as ProductDetailRow | null
}

export async function getCategories(options?: { petType?: string }) {
  const supabase = await createClient()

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
  const supabase = await createClient()

  const { data } = await supabase
    .from('brands')
    .select('id, name, slug, logo_url')
    .eq('is_active', true)
    .order('name')

  return data ?? []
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
  category: { id: number; name: string; slug: string; pet_type: string | null }
  brand: { id: number; name: string; slug: string }
  avg_rating: number | null
}

interface ProductDetailRow extends ProductRow {
  description: string | null
  source: string
  updated_at: string
  category: { id: number; name: string; slug: string; pet_type: string | null }
  brand: { id: number; name: string; slug: string; logo_url: string | null }
  reviews: {
    id: number
    rating: number
    comment: string | null
    created_at: string
    user: { full_name: string | null }
  }[]
}
