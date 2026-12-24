import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import { computeBatchSummary } from '@/lib/imports/catalog'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function fetchAllPaged<T>(
  runner: (from: number, to: number) => PromiseLike<{ data: unknown[] | null }>
): Promise<T[]> {
  const out: T[] = []
  let from = 0
  const pageSize = 1000
  while (true) {
    const { data } = await runner(from, from + pageSize - 1)
    if (!data || data.length === 0) break
    out.push(...(data as T[]))
    if (data.length < pageSize) break
    from += pageSize
  }
  return out
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { supabase } = await requireStaff()
    const { batchId } = await context.params
    if (!UUID_RE.test(batchId)) {
      return NextResponse.json({ error: 'Некоректний ID батча' }, { status: 400 })
    }

    const { data: batch, error: batchError } = await supabase
      .from('import_batches')
      .select(
        'id, kind, filename, source_date, status, default_options, summary, published_at, rolled_back_at, created_at'
      )
      .eq('id', batchId)
      .single()

    if (batchError || !batch) {
      return NextResponse.json({ error: 'Чернетку не знайдено' }, { status: 404 })
    }

    const [rows, products, { data: brands }] = await Promise.all([
      fetchAllPaged<Record<string, unknown>>((from, to) =>
        supabase
          .from('import_batch_rows')
          .select('*')
          .eq('batch_id', batchId)
          .order('row_index', { ascending: true })
          .range(from, to)
      ),
      fetchAllPaged<Record<string, unknown>>((from, to) =>
        supabase
          .from('products')
          .select(
            'id, sku, barcode, name, price, base_price, compare_at_price, stock_qty, unit, brand_id, active_promotion_id, is_active, category:categories(pet_type)'
          )
          .order('name', { ascending: true })
          .range(from, to)
      ),
      supabase.from('brands').select('id, name, slug').order('name', { ascending: true }),
    ])

    const summary = {
      ...(batch.summary as Record<string, unknown>),
      ...computeBatchSummary(
        rows as unknown as Array<{
          row_kind: string
          match_status: string
          approved: boolean
          warnings: Array<{ severity: string; code: string }> | null
        }>
      ),
    }

    return NextResponse.json({
      batch: { ...batch, summary },
      rows,
      products,
      brands: brands ?? [],
    })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка завантаження батча' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { supabase } = await requireStaff()
    const { batchId } = await context.params
    if (!UUID_RE.test(batchId)) {
      return NextResponse.json({ error: 'Некоректний ID батча' }, { status: 400 })
    }

    const { data: existing } = await supabase
      .from('import_batches')
      .select('status')
      .eq('id', batchId)
      .single()

    if (!existing) {
      return NextResponse.json({ error: 'Чернетку не знайдено' }, { status: 404 })
    }
    if (existing.status !== 'draft') {
      return NextResponse.json({ error: 'Видалити можна лише чернетку' }, { status: 409 })
    }

    const { error } = await supabase
      .from('import_batches')
      .update({ status: 'discarded' })
      .eq('id', batchId)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ discarded: true })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка видалення чернетки' },
      { status: 500 }
    )
  }
}
