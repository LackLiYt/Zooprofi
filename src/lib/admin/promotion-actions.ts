'use server'

import { requireStaff } from '@/lib/auth/require-staff'
import { revalidateCatalogPaths } from '@/lib/imports/catalog'
import { productMatchesAllTokens } from '@/lib/imports/matcher'
import type { EndCondition } from '@/lib/imports/types'

export interface PromotionCampaignRow {
  id: number
  title: string
  description: string | null
  discount_percent: number
  status: 'draft' | 'active' | 'paused' | 'expired' | 'archived'
  end_condition: EndCondition
  starts_at: string
  ends_at: string | null
  priority: number
  source: string
  source_batch_id: string | null
  created_at: string
  rules_count: number
  affected_products_count: number
  rules: Array<{
    id: number
    target_type: 'brand' | 'category' | 'product' | 'query_pattern'
    brand_id: number | null
    category_id: number | null
    product_id: number | null
    include_terms: string[]
    exclude_terms: string[]
    excluded_product_ids: number[]
    raw_source_text: string | null
  }>
}

export interface ImportBatchSummaryRow {
  id: string
  kind: 'price_list' | 'promotions' | 'text_paste'
  filename: string | null
  source_date: string | null
  status: 'draft' | 'published' | 'rolled_back' | 'discarded'
  summary: Record<string, unknown>
  published_at: string | null
  rolled_back_at: string | null
  created_at: string
}

async function fetchAllProducts<T>(
  supabase: Awaited<ReturnType<typeof requireStaff>>['supabase'],
  columns: string,
  orderCol: 'name' | 'id' = 'name'
): Promise<{ data: T[]; error: { code?: string; message?: string } | null }> {
  const all: T[] = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data, error } = await supabase
      .from('products')
      .select(columns)
      .order(orderCol, { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) return { data: [], error }
    if (!data || data.length === 0) break
    all.push(...(data as unknown as T[]))
    if (data.length < pageSize) break
    from += pageSize
  }
  return { data: all, error: null }
}

export async function getPromotionsOverview() {
  const { supabase } = await requireStaff()

  const [
    { data: promotions, error: promoErr },
    { data: rules },
    { data: products, error: prodErr },
    { data: brands },
    { data: categories },
    { data: batches },
  ] = await Promise.all([
    supabase
      .from('promotions')
      .select(
        'id, title, description, discount_percent, status, end_condition, starts_at, ends_at, priority, source, source_batch_id, created_at'
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('promotion_rules')
      .select(
        'id, promotion_id, target_type, brand_id, category_id, product_id, include_terms, exclude_terms, excluded_product_ids, raw_source_text'
      ),
    fetchAllProducts<{
      id: number
      sku: string
      barcode: string | null
      name: string
      slug: string
      price: number
      base_price: number | null
      compare_at_price: number | null
      stock_qty: number
      is_active: boolean
      brand_id: number | null
      category_id: number | null
      active_promotion_id: number | null
      unit: string | null
    }>(
      supabase,
      'id, sku, barcode, name, slug, price, base_price, compare_at_price, stock_qty, is_active, brand_id, category_id, active_promotion_id, unit',
      'name'
    ),
    supabase.from('brands').select('id, name, slug').order('name', { ascending: true }),
    supabase.from('categories').select('id, name, slug').order('name', { ascending: true }),
    supabase
      .from('import_batches')
      .select(
        'id, kind, filename, source_date, status, summary, published_at, rolled_back_at, created_at'
      )
      .neq('status', 'discarded')
      .order('created_at', { ascending: false })
      .limit(25),
  ])

  const isMissingSchema = (err: { code?: string; message?: string } | null) =>
    Boolean(
      err &&
        (err.code === '42P01' ||
          err.code === '42703' ||
          err.code === 'PGRST205' ||
          err.code === 'PGRST204' ||
          err.message?.includes('does not exist') ||
          err.message?.includes('schema cache'))
    )

  if (isMissingSchema(promoErr) || isMissingSchema(prodErr)) {
    const { data: legacyProducts } = await supabase
      .from('products')
      .select(
        'id, sku, name, slug, price, compare_at_price, stock_qty, is_active, brand_id, category_id'
      )
      .order('name', { ascending: true })

    return {
      migrationPending: true,
      campaigns: [] as PromotionCampaignRow[],
      products: (legacyProducts ?? []).map((p) => ({
        ...p,
        barcode: null,
        base_price: null,
        active_promotion_id: null,
        unit: null,
      })),
      brands: brands ?? [],
      categories: categories ?? [],
      batches: [] as ImportBatchSummaryRow[],
    }
  }

  const rulesByPromo = new Map<number, PromotionCampaignRow['rules']>()
  for (const r of rules ?? []) {
    const list = rulesByPromo.get(r.promotion_id) ?? []
    list.push({
      id: r.id,
      target_type: r.target_type,
      brand_id: r.brand_id,
      category_id: r.category_id,
      product_id: r.product_id,
      include_terms: r.include_terms ?? [],
      exclude_terms: r.exclude_terms ?? [],
      excluded_product_ids: r.excluded_product_ids ?? [],
      raw_source_text: r.raw_source_text ?? null,
    })
    rulesByPromo.set(r.promotion_id, list)
  }

  const countByPromo = new Map<number, number>()
  for (const p of products ?? []) {
    if (p.active_promotion_id) {
      countByPromo.set(p.active_promotion_id, (countByPromo.get(p.active_promotion_id) ?? 0) + 1)
    }
  }

  const campaigns: PromotionCampaignRow[] = (promotions ?? []).map((pr) => {
    const prRules = rulesByPromo.get(pr.id) ?? []
    return {
      ...pr,
      rules: prRules,
      rules_count: prRules.length,
      affected_products_count: countByPromo.get(pr.id) ?? 0,
    } as PromotionCampaignRow
  })

  return {
    migrationPending: false,
    campaigns,
    products: products ?? [],
    brands: brands ?? [],
    categories: categories ?? [],
    batches: (batches ?? []) as ImportBatchSummaryRow[],
  }
}

export interface CreateCampaignInput {
  title: string
  description?: string
  discountPercent: number
  endCondition: EndCondition
  endsAt?: string | null
  targetType: 'brand' | 'category' | 'product' | 'query_pattern'
  brandId?: number | null
  categoryId?: number | null
  productIds?: number[]
  includeTerms?: string[]
  excludeTerms?: string[]
  priority?: number
}

export async function previewCampaignMatches(input: {
  targetType: 'brand' | 'category' | 'product' | 'query_pattern'
  brandId?: number | null
  categoryId?: number | null
  productIds?: number[]
  includeTerms?: string[]
  excludeTerms?: string[]
}) {
  const { supabase } = await requireStaff()
  const { data: products } = await fetchAllProducts<{
    id: number
    sku: string
    name: string
    price: number
    base_price: number | null
    brand_id: number | null
    category_id: number | null
    stock_qty: number
    active_promotion_id: number | null
    external_group: string | null
  }>(
    supabase,
    'id, sku, name, price, base_price, brand_id, category_id, stock_qty, active_promotion_id, external_group',
    'id'
  )

  const includeTerms = (input.includeTerms ?? []).map((t) => t.trim()).filter(Boolean)
  const excludeTerms = (input.excludeTerms ?? []).map((t) => t.trim()).filter(Boolean)
  const productIdSet = new Set(input.productIds ?? [])

  const matched = products.filter((p) => {
    if (input.targetType === 'product') {
      return productIdSet.has(p.id)
    }
    if (input.targetType === 'brand' && (!input.brandId || p.brand_id !== input.brandId)) {
      return false
    }
    if (input.targetType === 'category' && (!input.categoryId || p.category_id !== input.categoryId)) {
      return false
    }
    if (input.targetType === 'query_pattern') {
      if (input.brandId && p.brand_id !== input.brandId) return false
      if (input.categoryId && p.category_id !== input.categoryId) return false
      if (includeTerms.length === 0) return false
    }

    const hay = `${p.name} ${p.sku} ${p.external_group ?? ''}`
    if (includeTerms.length > 0 && !includeTerms.every((t) => productMatchesAllTokens(hay, t))) {
      return false
    }
    if (excludeTerms.length > 0 && excludeTerms.some((t) => productMatchesAllTokens(hay, t))) {
      return false
    }
    return true
  })

  return {
    total: matched.length,
    conflicts: matched.filter((p) => p.active_promotion_id !== null).length,
    sample: matched.slice(0, 12).map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      basePrice: p.base_price ?? p.price,
      hasActivePromo: p.active_promotion_id !== null,
    })),
  }
}

export async function createPromotionCampaign(input: CreateCampaignInput) {
  const { supabase, user } = await requireStaff()

  if (!input.title.trim()) throw new Error('Вкажіть назву акції')
  if (
    !Number.isFinite(input.discountPercent) ||
    input.discountPercent <= 0 ||
    input.discountPercent > 95
  ) {
    throw new Error('Знижка має бути від 1% до 95%')
  }

  const includeTerms = (input.includeTerms ?? []).map((t) => t.trim()).filter(Boolean)
  const excludeTerms = (input.excludeTerms ?? []).map((t) => t.trim()).filter(Boolean)

  if (input.targetType === 'brand' && !input.brandId) {
    throw new Error('Оберіть бренд для акції')
  }
  if (input.targetType === 'category' && !input.categoryId) {
    throw new Error('Оберіть категорію для акції')
  }
  if (input.targetType === 'product' && (!input.productIds || input.productIds.length === 0)) {
    throw new Error('Оберіть хоча б один товар для акції')
  }
  if (input.targetType === 'query_pattern' && includeTerms.length === 0) {
    throw new Error('Вкажіть ключові слова для відбору товарів')
  }

  let endsAt: string | null = null
  if (input.endCondition === 'date') {
    if (!input.endsAt) throw new Error('Вкажіть дату закінчення акції')
    const parsed = new Date(input.endsAt)
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw new Error('Дата закінчення акції має бути в майбутньому')
    }
    endsAt = parsed.toISOString()
  }

  const { data: promo, error: promoErr } = await supabase
    .from('promotions')
    .insert({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      discount_percent: input.discountPercent,
      status: 'active',
      end_condition: input.endCondition,
      ends_at: endsAt,
      priority: input.priority ?? 0,
      source: 'manual',
      created_by: user.id,
    })
    .select('id')
    .single()

  if (promoErr || !promo) throw new Error(promoErr?.message ?? 'Не вдалося створити акцію')

  const cleanupOrphanPromo = async () => {
    await supabase.from('promotions').delete().eq('id', promo.id)
  }

  if (input.targetType === 'product') {
    const ruleRows = (input.productIds ?? []).map((productId) => ({
      promotion_id: promo.id,
      target_type: 'product',
      product_id: productId,
      include_terms: includeTerms,
      exclude_terms: excludeTerms,
    }))
    const { error } = await supabase.from('promotion_rules').insert(ruleRows)
    if (error) {
      await cleanupOrphanPromo()
      throw new Error(error.message)
    }
  } else {
    const { error } = await supabase.from('promotion_rules').insert({
      promotion_id: promo.id,
      target_type: input.targetType,
      brand_id: input.brandId ?? null,
      category_id: input.categoryId ?? null,
      product_id: null,
      include_terms: includeTerms,
      exclude_terms: excludeTerms,
    })
    if (error) {
      await cleanupOrphanPromo()
      throw new Error(error.message)
    }
  }

  const { error: recomputeErr } = await supabase.rpc('recompute_product_prices', {
    p_product_ids: null,
    p_rounding: 'integer',
    p_conflict_mode: 'highest_discount',
  })
  if (recomputeErr) {
    throw new Error(`Акцію створено, але перерахунок цін не вдався: ${recomputeErr.message}`)
  }

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action: 'create_promotion',
    target_table: 'promotions',
    target_id: String(promo.id),
    details: {
      title: input.title,
      discountPercent: input.discountPercent,
      endCondition: input.endCondition,
    },
  })

  revalidateCatalogPaths()
  return promo.id
}

export async function updatePromotionStatus(
  id: number,
  status: 'active' | 'paused' | 'archived'
) {
  const { supabase, user } = await requireStaff()

  if (status === 'active') {
    const { data: current } = await supabase
      .from('promotions')
      .select('end_condition, ends_at')
      .eq('id', id)
      .maybeSingle()

    if (
      current?.end_condition === 'date' &&
      current.ends_at &&
      new Date(current.ends_at).getTime() <= Date.now()
    ) {
      throw new Error(
        'Термін дії цієї акції вже минув. Скористайтесь кнопкою «Продовжити дату».'
      )
    }
  }

  const { error } = await supabase.from('promotions').update({ status }).eq('id', id)
  if (error) throw new Error(error.message)

  const { error: recomputeErr } = await supabase.rpc('recompute_product_prices', {
    p_product_ids: null,
    p_rounding: 'integer',
    p_conflict_mode: 'highest_discount',
  })
  if (recomputeErr) {
    throw new Error(`Помилка перерахунку цін: ${recomputeErr.message}`)
  }

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action: 'update_promotion_status',
    target_table: 'promotions',
    target_id: String(id),
    details: { status },
  })

  revalidateCatalogPaths()
}

export async function extendPromotionDate(id: number, newEndsAt: string) {
  const { supabase, user } = await requireStaff()
  const parsed = new Date(newEndsAt)
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    throw new Error('Нова дата закінчення має бути в майбутньому')
  }
  const iso = parsed.toISOString()

  const { error } = await supabase
    .from('promotions')
    .update({
      end_condition: 'date',
      ends_at: iso,
      status: 'active',
    })
    .eq('id', id)

  if (error) throw new Error(error.message)

  const { error: recomputeErr } = await supabase.rpc('recompute_product_prices', {
    p_product_ids: null,
    p_rounding: 'integer',
    p_conflict_mode: 'highest_discount',
  })
  if (recomputeErr) {
    throw new Error(`Помилка перерахунку цін: ${recomputeErr.message}`)
  }

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action: 'extend_promotion',
    target_table: 'promotions',
    target_id: String(id),
    details: { ends_at: iso },
  })

  revalidateCatalogPaths()
}

export async function runPromotionExpirationCheck() {
  const { supabase } = await requireStaff()
  const { data, error } = await supabase.rpc('deactivate_expired_promotions')
  if (error) throw new Error(error.message)
  revalidateCatalogPaths()
  return data
}
