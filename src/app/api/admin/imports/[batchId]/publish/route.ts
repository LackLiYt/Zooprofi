import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { chooseImportCategory, isPetType } from '@/lib/imports/pet-types'
import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import { revalidateCatalogPaths } from '@/lib/imports/catalog'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i


// The existing atomic RPC takes care of prices, draft creation and rollback.
// Only its own newly-created inactive products are eligible for classification.
async function categorizeCreatedDrafts(supabase: SupabaseClient, batchId: string): Promise<string | undefined> {
  try {
    const { data: batch, error: batchError } = await supabase
      .from('import_batches').select('kind, status, applied_snapshot').eq('id', batchId).single()
    if (batchError || !batch) throw new Error('snapshot')
    if (batch.kind !== 'price_list' || batch.status !== 'published') return
    const createdIds = (Array.isArray(batch.applied_snapshot) ? batch.applied_snapshot : [])
      .filter((item: { existed?: boolean; product_id?: number }) => item.existed === false && Number.isInteger(item.product_id))
      .map((item: { product_id: number }) => item.product_id)
    if (!createdIds.length) return
    const categoryResult = await supabase.from('categories').select('id, slug, pet_type').eq('is_active', true)
    if (categoryResult.error) throw new Error('categories')
    const rowsBySlug = new Map<string, { petType: unknown; group: string | null }>()
    for (let offset = 0; ; offset += 500) {
      const rowResult = await supabase.from('import_batch_rows')
        .select('row_index, parsed_data, resolution, matched_product_id')
        .eq('batch_id', batchId).eq('row_kind', 'product_price').eq('approved', true).is('matched_product_id', null)
        .order('row_index').range(offset, offset + 499)
      if (rowResult.error) throw new Error('rows')
      for (const row of rowResult.data ?? []) {
        const barcode = String(row.resolution?.barcode ?? row.parsed_data?.barcode ?? '').trim()
        const sku = barcode || 'IMP-' + createHash('md5').update(batchId.toLowerCase() + '-' + row.row_index).digest('hex').slice(0, 8)
        const slug = 'imp-' + sku.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase() + '-' + row.row_index
        rowsBySlug.set(slug, { petType: row.resolution?.pet_type, group: row.parsed_data?.group ?? null })
      }
      if ((rowResult.data ?? []).length < 500) break
    }
    let failures = 0
    for (let offset = 0; offset < createdIds.length; offset += 100) {
      const { data: products, error } = await supabase.from('products')
        .select('id, slug, name, category_id, is_active, source').in('id', createdIds.slice(offset, offset + 100))
      if (error) { failures += 1; continue }
      const groups = new Map<number, number[]>()
      for (const product of products ?? []) {
        if (product.category_id !== null || product.is_active || product.source !== 'excel_sync') continue
        const row = rowsBySlug.get(product.slug)
        if (!row) { failures += 1; continue }
        const petType = row.petType
        if (!isPetType(petType)) continue
        const category = chooseImportCategory(categoryResult.data ?? [], petType, product.name, row.group)
        if (!category) { failures += 1; continue }
        const ids = groups.get(category.id) ?? []
        ids.push(product.id)
        groups.set(category.id, ids)
      }
      for (const [categoryId, ids] of groups) {
        const { error: updateError } = await supabase.from('products').update({ category_id: categoryId })
          .in('id', ids).is('category_id', null).eq('is_active', false).eq('source', 'excel_sync')
        if (updateError) failures += ids.length
      }
    }
    if (failures) return 'Не всі нові товари вдалося категоризувати. Перевірте категорії у чернетках.'
  } catch {
    return 'Імпорт виконано, але категоризацію нових чернеток не підтверджено. Перевірте товари вручну.'
  }
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { supabase, user } = await requireStaff()
    const { batchId } = await context.params
    if (!UUID_RE.test(batchId)) {
      return NextResponse.json({ error: 'Некоректний ID батча' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('apply_import_batch', {
      p_batch_id: batchId,
      p_actor_id: user.id,
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const classificationWarning = await categorizeCreatedDrafts(supabase, batchId)
    revalidateCatalogPaths()
    return NextResponse.json({ published: true, result: data, classificationWarning })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка публікації' },
      { status: 500 }
    )
  }
}
