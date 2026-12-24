import crypto from 'node:crypto'
import ExcelJS from 'exceljs'
import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import {
  DEFAULT_IMPORT_OPTIONS,
  detectWorkbookKind,
  isPriceJumpHigh,
  matchPriceRow,
  matchPromoRule,
  normalizeText,
  parsePriceListWorkbook,
  parsePromotionsText,
  parsePromotionsWorkbook,
  type ImportKind,
  type ImportOptions,
  type ImportWarning,
  type MatchOutcome,
  type ParsedPromoRule,
} from '@/lib/imports'
import {
  computeBatchSummary,
  loadActivePromotionsMap,
  loadCatalogIndex,
} from '@/lib/imports/catalog'

import { inferPetType } from '@/lib/imports/pet-types'

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MB

function isZipXlsx(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)
}

function parseOptions(raw: unknown): ImportOptions {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<ImportOptions>
  return {
    conflictMode: obj.conflictMode === 'specific_priority' ? 'specific_priority' : DEFAULT_IMPORT_OPTIONS.conflictMode,
    roundingMode:
      obj.roundingMode === 'exact' || obj.roundingMode === 'half_uah'
        ? obj.roundingMode
        : DEFAULT_IMPORT_OPTIONS.roundingMode,
    createNewAsDrafts: Boolean(obj.createNewAsDrafts),
    defaultYear:
      typeof obj.defaultYear === 'number' && obj.defaultYear >= 2024 && obj.defaultYear <= 2040
        ? obj.defaultYear
        : undefined,
  }
}

function buildPromoResolution(
  rule: ParsedPromoRule,
  outcome: MatchOutcome,
  brandNameById: Map<number, string>,
  brandAliasesById: Map<number, Set<string>>
): Record<string, unknown> {
  const resolution: Record<string, unknown> = { candidates: outcome.candidates }

  if (outcome.matchedProductId) {
    resolution.target_type = 'product'
    return resolution
  }

  if (outcome.matchedBrandId) {
    const brandName = (brandNameById.get(outcome.matchedBrandId) ?? '').toLowerCase()
    const aliases = brandAliasesById.get(outcome.matchedBrandId) ?? new Set<string>()
    const hintNorm = rule.brandHint ? normalizeText(rule.brandHint) : ''

    const extraTerms = rule.includeTerms.filter((t) => {
      const lower = t.toLowerCase().trim()
      const norm = normalizeText(t)
      if (!lower) return false
      if (lower === brandName || aliases.has(lower) || aliases.has(norm)) return false
      if (hintNorm && norm === hintNorm && !rule.barcodeSuffix) return false
      return true
    })

    resolution.include_terms = extraTerms
    resolution.target_type = extraTerms.length === 0 ? 'brand' : 'query_pattern'
    resolution.exclude_terms = rule.excludeTerms
  }

  return resolution
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireStaff()
    const contentType = request.headers.get('content-type') ?? ''

    let kind: ImportKind = 'promotions'
    let filename: string | null = null
    let fileHash: string | null = null
    let sourceDate: string | null = null
    let options: ImportOptions = DEFAULT_IMPORT_OPTIONS
    let fileWarnings: ImportWarning[] = []
    let stagedRows: Array<Record<string, unknown>> = []

    const [catalog, activePromos, categoryResponse] = await Promise.all([
      loadCatalogIndex(supabase),
      loadActivePromotionsMap(supabase),
      supabase.from("categories").select("id, pet_type"),
    ])
    const petByCategory = new Map((categoryResponse.data ?? []).map(c => [c.id, c.pet_type]))
    const productById = new Map(catalog.products.map((p) => [p.id, p]))
    const brandNameById = new Map(catalog.brands.map((b) => [b.id, b.name]))
    const brandAliasesById = new Map<number, Set<string>>()
    for (const a of catalog.aliases) {
      if (a.entity_type === 'brand' && a.brand_id) {
        const set = brandAliasesById.get(a.brand_id) ?? new Set<string>()
        set.add(a.raw_text.toLowerCase())
        set.add(normalizeText(a.raw_text))
        brandAliasesById.set(a.brand_id, set)
      }
    }

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const file = formData.get('file')
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Файл не передано' }, { status: 400 })
      }
      if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: 'Некоректний розмір файлу (максимум 10 МБ)' }, { status: 400 })
      }
      if (!file.name.toLowerCase().endsWith('.xlsx')) {
        return NextResponse.json(
          { error: 'Підтримуються лише файли .xlsx (старий .xls перезбережіть в Excel як .xlsx)' },
          { status: 400 }
        )
      }

      const optionsRaw = formData.get('options')
      if (typeof optionsRaw === 'string' && optionsRaw.trim()) {
        try {
          options = parseOptions(JSON.parse(optionsRaw))
        } catch {
          return NextResponse.json({ error: 'Некоректний JSON у полі options' }, { status: 400 })
        }
      }

      const forcedKind = formData.get('kind')
      const buffer = Buffer.from(await file.arrayBuffer())
      if (!isZipXlsx(buffer)) {
        return NextResponse.json({ error: 'Файл не є коректним документом .xlsx' }, { status: 400 })
      }

      filename = file.name.slice(0, 200)
      fileHash = crypto.createHash('sha256').update(buffer).digest('hex')

      // Check for duplicate file hash in prior batches
      const { data: dupBatch } = await supabase
        .from('import_batches')
        .select('id, created_at, status')
        .eq('file_hash', fileHash)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (dupBatch) {
        fileWarnings.push({
          code: 'duplicate_file',
          message: `Цей самий файл вже завантажували (${new Date(dupBatch.created_at).toLocaleString('uk-UA')}, статус: ${dupBatch.status})`,
          severity: 'warning',
        })
      }

      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0])

      const detected =
        forcedKind === 'price_list' || forcedKind === 'promotions'
          ? forcedKind
          : detectWorkbookKind(workbook)

      if (detected === 'unknown') {
        return NextResponse.json(
          { error: 'Не вдалося розпізнати структуру файлу. Оберіть тип вручну («Прайс-лист» або «Акції»).' },
          { status: 400 }
        )
      }

      kind = detected

      if (kind === 'price_list') {
        const parsed = parsePriceListWorkbook(workbook)
        sourceDate = parsed.sourceDate
        fileWarnings = [...fileWarnings, ...parsed.warnings]

        stagedRows = parsed.rows.map((r) => {
          const outcome = matchPriceRow(r, catalog)
          const warnings = [...outcome.warnings]
          let approved = outcome.approved

          if (outcome.matchedProductId) {
            const existing = productById.get(outcome.matchedProductId)
            const oldBase = existing?.base_price ?? existing?.price ?? null
            if (isPriceJumpHigh(oldBase, r.price)) {
              warnings.push({
                code: 'price_jump_high',
                message: `Різка зміна ціни: ${oldBase} → ${r.price} грн (≥30%)`,
                severity: 'blocking',
              })
              approved = false
            }
          }

          const categoryId = outcome.matchedProductId ? productById.get(outcome.matchedProductId)?.category_id : null
          const catalogPet = categoryId ? petByCategory.get(categoryId) : null
          const detectedPet = r.petInference ?? inferPetType(r.name, r.group)
          const petInference = catalogPet ? inferPetType(r.name, r.group, catalogPet) : detectedPet
          return {
            row_index: r.rowIndex,
            row_kind: 'product_price',
            raw_data: { text: r.rawName, barcode: r.barcode, price: r.price, unit: r.unit },
            parsed_data: { ...r, petInference: detectedPet },
            match_status: outcome.status,
            match_confidence: outcome.confidence,
            matched_product_id: outcome.matchedProductId,
            matched_brand_id: outcome.matchedBrandId,
            matched_product_ids: outcome.matchedProductIds,
            warnings,
            resolution: { candidates: outcome.candidates, pet_type: detectedPet.petType, catalog_pet_type: petInference.source === "catalog" ? petInference.petType : null },
            approved,
          }
        })
      } else {
        const parsed = parsePromotionsWorkbook(workbook, { defaultYear: options.defaultYear })
        fileWarnings = [...fileWarnings, ...parsed.warnings]

        stagedRows = parsed.rows.map((r) => {
          const outcome = matchPromoRule(r, catalog)
          const warnings = [...outcome.warnings]
          let approved = outcome.approved

          const overlappingPromos = new Set<string>()
          for (const pid of outcome.matchedProductIds) {
            const prod = productById.get(pid)
            if (prod?.active_promotion_id) {
              const ap = activePromos.get(prod.active_promotion_id)
              if (ap) overlappingPromos.add(`${ap.title} (-${ap.discount_percent}%)`)
            }
          }
          if (overlappingPromos.size > 0) {
            warnings.push({
              code: 'promo_overlap',
              message: `Перетин з діючими акціями: ${Array.from(overlappingPromos).slice(0, 3).join(', ')}`,
              severity: 'warning',
            })
            approved = false
          }

          return {
            row_index: r.rowIndex,
            row_kind: 'promo_rule',
            raw_data: { text: r.rawText },
            parsed_data: r,
            match_status: outcome.status,
            match_confidence: outcome.confidence,
            matched_product_id: outcome.matchedProductId,
            matched_brand_id: outcome.matchedBrandId,
            matched_product_ids: outcome.matchedProductIds,
            warnings,
            resolution: buildPromoResolution(r, outcome, brandNameById, brandAliasesById),
            approved,
          }
        })
      }
    } else {
      let body: { text?: string; options?: Partial<ImportOptions> }
      try {
        body = (await request.json()) as { text?: string; options?: Partial<ImportOptions> }
      } catch {
        return NextResponse.json({ error: 'Некоректний JSON у тілі запиту' }, { status: 400 })
      }
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text) {
        return NextResponse.json({ error: 'Вставте текст акцій для розбору' }, { status: 400 })
      }
      if (text.length > 100_000) {
        return NextResponse.json({ error: 'Текст занадто великий (макс. 100 000 символів)' }, { status: 400 })
      }

      kind = 'text_paste'
      filename = 'Вставка тексту'
      fileHash = crypto.createHash('sha256').update(text).digest('hex')
      options = parseOptions(body.options)

      const parsed = parsePromotionsText(text, { defaultYear: options.defaultYear })
      fileWarnings = [...parsed.warnings]

      stagedRows = parsed.rows.map((r) => {
        const outcome = matchPromoRule(r, catalog)
        const warnings = [...outcome.warnings]
        let approved = outcome.approved

        const overlappingPromos = new Set<string>()
        for (const pid of outcome.matchedProductIds) {
          const prod = productById.get(pid)
          if (prod?.active_promotion_id) {
            const ap = activePromos.get(prod.active_promotion_id)
            if (ap) overlappingPromos.add(`${ap.title} (-${ap.discount_percent}%)`)
          }
        }
        if (overlappingPromos.size > 0) {
          warnings.push({
            code: 'promo_overlap',
            message: `Перетин з діючими акціями: ${Array.from(overlappingPromos).slice(0, 3).join(', ')}`,
            severity: 'warning',
          })
          approved = false
        }

        return {
          row_index: r.rowIndex,
          row_kind: 'promo_rule',
          raw_data: { text: r.rawText },
          parsed_data: r,
          match_status: outcome.status,
          match_confidence: outcome.confidence,
          matched_product_id: outcome.matchedProductId,
          matched_brand_id: outcome.matchedBrandId,
          matched_product_ids: outcome.matchedProductIds,
          warnings,
          resolution: buildPromoResolution(r, outcome, brandNameById, brandAliasesById),
          approved,
        }
      })
    }

    const summary = {
      ...computeBatchSummary(
        stagedRows as Array<{
          row_kind: string
          match_status: string
          approved: boolean
          warnings: Array<{ severity: string; code: string }> | null
        }>
      ),
      fileWarnings,
    }

    const { data: batch, error: batchError } = await supabase
      .from('import_batches')
      .insert({
        kind,
        filename,
        file_hash: fileHash,
        source_date: sourceDate,
        status: 'draft',
        default_options: options,
        summary,
        created_by: user.id,
      })
      .select('id, kind, filename, source_date, status, summary, default_options, created_at')
      .single()

    if (batchError || !batch) {
      return NextResponse.json({ error: batchError?.message ?? 'Не вдалося створити чернетку імпорту' }, { status: 500 })
    }

    if (stagedRows.length > 0) {
      const payload = stagedRows.map((row) => ({
        batch_id: batch.id,
        ...row,
      }))
      // Insert in chunks of 200 to stay well under payload limits
      for (let i = 0; i < payload.length; i += 200) {
        const chunk = payload.slice(i, i + 200)
        const { error: rowsError } = await supabase.from('import_batch_rows').insert(chunk)
        if (rowsError) {
          await supabase.from('import_batches').delete().eq('id', batch.id)
          return NextResponse.json({ error: rowsError.message }, { status: 500 })
        }
      }
    }

    return NextResponse.json({ batchId: batch.id, batch })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка розбору файлу' },
      { status: 500 }
    )
  }
}
