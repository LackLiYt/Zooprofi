import { revalidatePath } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CatalogAlias, CatalogBrand, CatalogIndex, CatalogProduct } from './index'

export function revalidateCatalogPaths() {
  revalidatePath('/')
  revalidatePath('/promotions')
  revalidatePath('/products/[slug]', 'page')
  revalidatePath('/categories/[slug]', 'page')
  revalidatePath('/search')
  revalidatePath('/admin')
  revalidatePath('/admin/products')
  revalidatePath('/admin/promotions')
  revalidatePath('/admin/promotions/import')
}

async function fetchPaged<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{ data: unknown[] | null }>
): Promise<T[]> {
  const out: T[] = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data } = await queryBuilder(from, from + pageSize - 1)
    if (!data || data.length === 0) break
    out.push(...(data as T[]))
    if (data.length < pageSize) break
    from += pageSize
  }
  return out
}

export async function loadCatalogIndex(supabase: SupabaseClient): Promise<CatalogIndex> {
  const [products, brands, aliases] = await Promise.all([
    fetchPaged<CatalogProduct>((from, to) =>
      supabase
        .from('products')
        .select(
          'id, sku, barcode, name, price, base_price, compare_at_price, stock_qty, unit, brand_id, category_id, external_group, active_promotion_id, is_active'
        )
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchPaged<CatalogBrand>((from, to) =>
      supabase
        .from('brands')
        .select('id, name, slug')
        .order('name', { ascending: true })
        .range(from, to)
    ),
    fetchPaged<CatalogAlias>((from, to) =>
      supabase
        .from('product_aliases')
        .select('entity_type, raw_text, brand_id, product_id')
        .range(from, to)
    ),
  ])

  return { products, brands, aliases }
}

export interface ActivePromoSnapshot {
  id: number
  title: string
  discount_percent: number
  end_condition: string
  ends_at: string | null
}

export async function loadActivePromotionsMap(
  supabase: SupabaseClient
): Promise<Map<number, ActivePromoSnapshot>> {
  const { data } = await supabase
    .from('promotions')
    .select('id, title, discount_percent, end_condition, ends_at')
    .eq('status', 'active')

  const map = new Map<number, ActivePromoSnapshot>()
  for (const row of (data ?? []) as ActivePromoSnapshot[]) {
    map.set(row.id, row)
  }
  return map
}

export function computeBatchSummary(
  rows: Array<{
    row_kind: string
    match_status: string
    approved: boolean
    warnings: Array<{ severity: string; code: string }> | null
  }>
) {
  let total = 0
  let ready = 0
  let needsReview = 0
  let conflicts = 0
  let unmatched = 0
  let approved = 0

  for (const row of rows) {
    if (row.row_kind !== 'product_price' && row.row_kind !== 'promo_rule') continue
    total += 1
    if (row.approved) approved += 1

    const warnings = row.warnings ?? []
    const hasConflict = warnings.some(
      (w) =>
        w.code === 'promo_overlap' ||
        w.code === 'duplicate_barcode' ||
        w.code === 'price_jump_high'
    )
    const hasBlocking = warnings.some(
      (w) => w.severity === 'blocking' || w.code === 'unit_weight_mismatch'
    )

    if (row.match_status === 'unmatched') {
      unmatched += 1
    } else if (hasConflict || row.match_status === 'conflict') {
      conflicts += 1
    } else if (hasBlocking || row.match_status === 'ambiguous' || !row.approved) {
      needsReview += 1
    } else {
      ready += 1
    }
  }

  return { total, ready, needsReview, conflicts, unmatched, approved }
}
