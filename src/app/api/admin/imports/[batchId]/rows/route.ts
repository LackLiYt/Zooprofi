import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import { isPetType } from '@/lib/imports/pet-types'
import { normalizeText } from '@/lib/imports'
import { computeBatchSummary } from '@/lib/imports/catalog'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface RowPatch {
  id: number
  approved?: boolean
  matched_product_id?: number | null
  matched_brand_id?: number | null
  resolution?: Record<string, unknown>
  saveAlias?: boolean
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { supabase, user } = await requireStaff()
    const { batchId } = await context.params
    if (!UUID_RE.test(batchId)) {
      return NextResponse.json({ error: 'Некоректний ID батча' }, { status: 400 })
    }

    const { data: batch } = await supabase
      .from('import_batches')
      .select('id, status, default_options, summary')
      .eq('id', batchId)
      .single()

    if (!batch) {
      return NextResponse.json({ error: 'Чернетку не знайдено' }, { status: 404 })
    }
    if (batch.status !== 'draft') {
      return NextResponse.json({ error: 'Редагувати можна лише чернетку' }, { status: 409 })
    }

    const body = (await request.json()) as {
      rows?: RowPatch[]
      bulkAction?: 'approve_ready' | 'skip_question_marks' | 'approve_all' | 'unapprove_all'
      defaultOptions?: Record<string, unknown>
    }

    if (body.defaultOptions && typeof body.defaultOptions === 'object') {
      const merged = { ...(batch.default_options as Record<string, unknown>), ...body.defaultOptions }
      await supabase
        .from('import_batches')
        .update({ default_options: merged })
        .eq('id', batchId)
    }

    if (body.bulkAction) {
      const { data: allRows } = await supabase
        .from('import_batch_rows')
        .select('id, row_kind, match_status, warnings, matched_product_id, matched_brand_id, approved')
        .eq('batch_id', batchId)

      const toApprove: number[] = []
      const toUnapprove: number[] = []

      for (const r of allRows ?? []) {
        if (r.row_kind !== 'product_price' && r.row_kind !== 'promo_rule') continue
        const warnings = (r.warnings ?? []) as Array<{ severity: string; code: string }>
        const hasBlocking = warnings.some((w) => w.severity === 'blocking' || w.code === 'unit_weight_mismatch')
        const hasQ = warnings.some((w) => w.code === 'question_marks')

        if (body.bulkAction === 'approve_ready') {
          const createDrafts = Boolean((batch.default_options as Record<string, unknown>)?.createNewAsDrafts)
          const hasValidTarget =
            r.row_kind === 'product_price'
              ? Boolean(r.matched_product_id || (createDrafts && r.matched_brand_id))
              : Boolean(r.matched_product_id || r.matched_brand_id)
          if (!hasBlocking && r.match_status !== 'ambiguous' && hasValidTarget) {
            toApprove.push(r.id)
          }
        } else if (body.bulkAction === 'skip_question_marks' && hasQ) {
          toUnapprove.push(r.id)
        } else if (body.bulkAction === 'approve_all') {
          toApprove.push(r.id)
        } else if (body.bulkAction === 'unapprove_all') {
          toUnapprove.push(r.id)
        }
      }

      if (toApprove.length > 0) {
        await supabase
          .from('import_batch_rows')
          .update({ approved: true })
          .eq('batch_id', batchId)
          .in('id', toApprove)
      }
      if (toUnapprove.length > 0) {
        await supabase
          .from('import_batch_rows')
          .update({ approved: false })
          .eq('batch_id', batchId)
          .in('id', toUnapprove)
      }
    }

    if (Array.isArray(body.rows)) {
      for (const patch of body.rows) {
        if (!Number.isInteger(patch.id)) continue

        const { data: existing } = await supabase
          .from('import_batch_rows')
          .select('id, raw_data, parsed_data, resolution, matched_product_id, matched_brand_id')
          .eq('id', patch.id)
          .eq('batch_id', batchId)
          .maybeSingle()

        if (!existing) continue

        const updatePayload: Record<string, unknown> = {}
        if (typeof patch.approved === 'boolean') updatePayload.approved = patch.approved
        if (patch.matched_product_id !== undefined) {
          updatePayload.matched_product_id = patch.matched_product_id
          if (patch.matched_product_id !== null) {
            updatePayload.match_status = 'exact'
            updatePayload.match_confidence = 1
          }
        }
        if (patch.matched_brand_id !== undefined) {
          updatePayload.matched_brand_id = patch.matched_brand_id
        }
        if (patch.resolution && typeof patch.resolution === 'object') {
          if (Object.prototype.hasOwnProperty.call(patch.resolution, "pet_type") && patch.resolution.pet_type !== null && !isPetType(patch.resolution.pet_type)) {
            return NextResponse.json({ error: "Некоректний вид тварини" }, { status: 400 })
          }
          updatePayload.resolution = {
            ...(existing.resolution as Record<string, unknown>),
            ...patch.resolution,
          }
        }

        if (Object.keys(updatePayload).length > 0) {
          const { error: updateError } = await supabase
            .from('import_batch_rows')
            .update(updatePayload)
            .eq('id', patch.id)
            .eq('batch_id', batchId)
          if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })
        }

        // Persist manual mapping into product_aliases for future imports
        if (patch.saveAlias) {
          const parsedData = existing.parsed_data as { includeText?: string; name?: string }
          const rawText = parsedData.includeText ?? parsedData.name ?? (existing.raw_data as { text?: string }).text ?? ''
          const normKey = normalizeText(rawText)
          const targetProductId = patch.matched_product_id ?? existing.matched_product_id
          const targetBrandId = patch.matched_brand_id ?? existing.matched_brand_id

          if (normKey && targetProductId) {
            await supabase.from('product_aliases').upsert(
              {
                entity_type: 'product',
                raw_text: normKey,
                product_id: targetProductId,
                brand_id: null,
                created_by: user.id,
              },
              { onConflict: 'entity_type,raw_text' }
            )
          } else if (normKey && targetBrandId) {
            await supabase.from('product_aliases').upsert(
              {
                entity_type: 'brand',
                raw_text: normKey,
                brand_id: targetBrandId,
                product_id: null,
                created_by: user.id,
              },
              { onConflict: 'entity_type,raw_text' }
            )
          }
        }
      }
    }

    // Recompute summary after updates
    const { data: refreshedRows } = await supabase
      .from('import_batch_rows')
      .select('row_kind, match_status, approved, warnings')
      .eq('batch_id', batchId)

    const summary = {
      ...(batch.summary as Record<string, unknown>),
      ...computeBatchSummary((refreshedRows ?? []) as Array<{
        row_kind: string
        match_status: string
        approved: boolean
        warnings: Array<{ severity: string; code: string }> | null
      }>),
    }

    await supabase.from('import_batches').update({ summary }).eq('id', batchId)

    return NextResponse.json({ ok: true, summary })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка оновлення рядків' },
      { status: 500 }
    )
  }
}
