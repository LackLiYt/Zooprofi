import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import { isPetType } from '@/lib/imports/pet-types'
import { normalizeText } from '@/lib/imports'
import { computeBatchSummary } from '@/lib/imports/catalog'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VALID_ROUNDING = new Set(['integer', 'half_uah', 'exact'])
const VALID_CONFLICT = new Set(['highest_discount', 'specific_priority'])

interface RowPatch {
  id: number
  approved?: boolean
  matched_product_id?: number | null
  matched_brand_id?: number | null
  resolution?: Record<string, unknown>
  saveAlias?: boolean
}

async function fetchAllBatchRows<T>(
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

async function updateIdsChunked(
  supabase: Awaited<ReturnType<typeof requireStaff>>['supabase'],
  batchId: string,
  ids: number[],
  approved: boolean
) {
  const chunkSize = 500
  for (let i = 0; i < ids.length; i += chunkSize) {
    const slice = ids.slice(i, i + chunkSize)
    const { error } = await supabase
      .from('import_batch_rows')
      .update({ approved })
      .eq('batch_id', batchId)
      .in('id', slice)
    if (error) throw new Error(error.message)
  }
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

    let activeDefaultOptions = { ...(batch.default_options as Record<string, unknown>) }

    if (body.defaultOptions && typeof body.defaultOptions === 'object') {
      const safeOpts: Record<string, unknown> = {}
      if (
        typeof body.defaultOptions.roundingMode === 'string' &&
        VALID_ROUNDING.has(body.defaultOptions.roundingMode)
      ) {
        safeOpts.roundingMode = body.defaultOptions.roundingMode
      }
      if (
        typeof body.defaultOptions.conflictMode === 'string' &&
        VALID_CONFLICT.has(body.defaultOptions.conflictMode)
      ) {
        safeOpts.conflictMode = body.defaultOptions.conflictMode
      }
      if (typeof body.defaultOptions.createNewAsDrafts === 'boolean') {
        safeOpts.createNewAsDrafts = body.defaultOptions.createNewAsDrafts
      }

      if (Object.keys(safeOpts).length > 0) {
        activeDefaultOptions = { ...activeDefaultOptions, ...safeOpts }
        const { error: optErr } = await supabase
          .from('import_batches')
          .update({ default_options: activeDefaultOptions })
          .eq('id', batchId)
        if (optErr) return NextResponse.json({ error: optErr.message }, { status: 500 })
      }
    }

    if (body.bulkAction) {
      const allRows = await fetchAllBatchRows<{
        id: number
        row_kind: string
        match_status: string
        warnings: Array<{ severity: string; code: string }> | null
        matched_product_id: number | null
        matched_brand_id: number | null
        approved: boolean
      }>((from, to) =>
        supabase
          .from('import_batch_rows')
          .select(
            'id, row_kind, match_status, warnings, matched_product_id, matched_brand_id, approved'
          )
          .eq('batch_id', batchId)
          .range(from, to)
      )

      const toApprove: number[] = []
      const toUnapprove: number[] = []

      for (const r of allRows) {
        if (r.row_kind !== 'product_price' && r.row_kind !== 'promo_rule') continue
        const warnings = r.warnings ?? []
        const hasBlocking = warnings.some(
          (w) => w.severity === 'blocking' || w.code === 'unit_weight_mismatch'
        )
        const hasQ = warnings.some((w) => w.code === 'question_marks')

        if (body.bulkAction === 'approve_ready') {
          const createDrafts = Boolean(activeDefaultOptions.createNewAsDrafts)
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
        await updateIdsChunked(supabase, batchId, toApprove, true)
      }
      if (toUnapprove.length > 0) {
        await updateIdsChunked(supabase, batchId, toUnapprove, false)
      }
    }

    if (Array.isArray(body.rows)) {
      for (const patch of body.rows) {
        if (!Number.isInteger(patch.id)) continue

        const { data: existing } = await supabase
          .from('import_batch_rows')
          .select(
            'id, row_kind, raw_data, parsed_data, resolution, warnings, matched_product_id, matched_brand_id'
          )
          .eq('id', patch.id)
          .eq('batch_id', batchId)
          .maybeSingle()

        if (!existing) continue

        const updatePayload: Record<string, unknown> = {}
        const existingResolution = { ...((existing.resolution as Record<string, unknown>) ?? {}) }
        let resolutionChanged = false

        if (typeof patch.approved === 'boolean') updatePayload.approved = patch.approved

        const nextProductId =
          patch.matched_product_id !== undefined
            ? patch.matched_product_id
            : existing.matched_product_id
        const nextBrandId =
          patch.matched_brand_id !== undefined
            ? patch.matched_brand_id
            : existing.matched_brand_id

        const targetChanged =
          patch.matched_product_id !== undefined || patch.matched_brand_id !== undefined

        if (patch.matched_product_id !== undefined) {
          updatePayload.matched_product_id = patch.matched_product_id
        }
        if (patch.matched_brand_id !== undefined) {
          updatePayload.matched_brand_id = patch.matched_brand_id
        }

        if (patch.resolution && typeof patch.resolution === 'object') {
          if (
            Object.prototype.hasOwnProperty.call(patch.resolution, 'pet_type') &&
            patch.resolution.pet_type !== null &&
            !isPetType(patch.resolution.pet_type)
          ) {
            return NextResponse.json({ error: 'Некоректний вид тварини' }, { status: 400 })
          }
          Object.assign(existingResolution, patch.resolution)
          resolutionChanged = true
        }

        // Keep match_status, resolution.target_type, and obsolete warnings synchronized when staff reassigns product/brand
        if (targetChanged) {
          const existingWarnings = Array.isArray(existing.warnings)
            ? (existing.warnings as Array<{ severity: string; code: string; message: string }>)
            : []

          if (existing.row_kind === 'promo_rule') {
            const parsedInclude = Array.isArray(
              (existing.parsed_data as { includeTerms?: unknown } | null)?.includeTerms
            )
              ? ((existing.parsed_data as { includeTerms: string[] }).includeTerms)
              : []
            const resInclude = Array.isArray(existingResolution.include_terms)
              ? (existingResolution.include_terms as string[])
              : parsedInclude

            if (nextProductId !== null) {
              updatePayload.match_status = 'exact'
              updatePayload.match_confidence = 1
              if (!patch.resolution?.target_type) {
                existingResolution.target_type = 'product'
                resolutionChanged = true
              }
              updatePayload.warnings = existingWarnings.filter(
                (w) => w.code !== 'unmatched' && w.code !== 'ambiguous_match'
              )
            } else if (nextBrandId !== null) {
              updatePayload.match_status = 'exact'
              updatePayload.match_confidence = 0.9
              if (!patch.resolution?.target_type) {
                existingResolution.target_type = resInclude.length > 0 ? 'query_pattern' : 'brand'
                resolutionChanged = true
              }
              updatePayload.warnings = existingWarnings.filter(
                (w) => w.code !== 'unmatched' && w.code !== 'ambiguous_match'
              )
            } else {
              updatePayload.match_status = 'unmatched'
              updatePayload.match_confidence = 0
            }
          } else if (existing.row_kind === 'product_price') {
            if (nextProductId !== null) {
              updatePayload.match_status = 'exact'
              updatePayload.match_confidence = 1
              updatePayload.warnings = existingWarnings.filter(
                (w) => w.code !== 'unmatched' && w.code !== 'ambiguous_match'
              )
            } else if (nextBrandId !== null) {
              updatePayload.match_status = 'unmatched'
              updatePayload.warnings = existingWarnings.filter((w) => w.code !== 'unmatched')
            }
          }
        }

        if (resolutionChanged) {
          updatePayload.resolution = existingResolution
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
          const rawText =
            parsedData.includeText ??
            parsedData.name ??
            (existing.raw_data as { text?: string }).text ??
            ''
          const normKey = normalizeText(rawText)

          if (normKey && nextProductId) {
            await supabase.from('product_aliases').upsert(
              {
                entity_type: 'product',
                raw_text: normKey,
                product_id: nextProductId,
                brand_id: null,
                created_by: user.id,
              },
              { onConflict: 'entity_type,raw_text' }
            )
          } else if (normKey && nextBrandId) {
            await supabase.from('product_aliases').upsert(
              {
                entity_type: 'brand',
                raw_text: normKey,
                brand_id: nextBrandId,
                product_id: null,
                created_by: user.id,
              },
              { onConflict: 'entity_type,raw_text' }
            )
          }
        }
      }
    }

    // Recompute summary across ALL rows in the batch (not capped at 1000)
    const refreshedRows = await fetchAllBatchRows<{
      row_kind: string
      match_status: string
      approved: boolean
      warnings: Array<{ severity: string; code: string }> | null
    }>((from, to) =>
      supabase
        .from('import_batch_rows')
        .select('row_kind, match_status, approved, warnings')
        .eq('batch_id', batchId)
        .range(from, to)
    )

    const summary = {
      ...(batch.summary as Record<string, unknown>),
      ...computeBatchSummary(refreshedRows),
    }

    const { error: sumErr } = await supabase
      .from('import_batches')
      .update({ summary })
      .eq('id', batchId)
    if (sumErr) return NextResponse.json({ error: sumErr.message }, { status: 500 })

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
