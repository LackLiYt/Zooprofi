'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatPrice, kyivEndOfDayFromInput } from '@/lib/format'
import { createBrand } from '@/lib/admin/brand-actions'
import { buildImportHref, resolveImportReturnTarget } from '@/lib/imports/navigation'
import { PET_TYPE_OPTIONS, isPetType, inferPetType, type PetInference } from '@/lib/imports/pet-types'
import type { ConflictMode, ImportWarning, RoundingMode } from '@/lib/imports/types'

interface BatchData {
  id: string
  kind: 'price_list' | 'promotions' | 'text_paste'
  filename: string | null
  source_date: string | null
  status: 'draft' | 'published' | 'rolled_back' | 'discarded'
  default_options: {
    conflictMode?: ConflictMode
    roundingMode?: RoundingMode
    createNewAsDrafts?: boolean
  }
  summary: {
    total?: number
    ready?: number
    needsReview?: number
    conflicts?: number
    unmatched?: number
    approved?: number
    published_updated?: number
    published_created?: number
    published_skipped?: number
    fileWarnings?: ImportWarning[]
  }
}

interface BatchRow {
  id: number
  row_index: number
  row_kind: string
  raw_data: { text?: string; barcode?: string | null; price?: number | null; unit?: string | null }
  parsed_data: {
    name?: string
    petInference?: PetInference
    barcode?: string | null
    barcodeSuffix?: string | null
    price?: number | null
    unit?: string | null
    supplier?: string | null
    group?: string | null
    brandLabel?: string | null
    brandHint?: string | null
    blockTitle?: string
    discountPercent?: number
    endCondition?: 'date' | 'while_in_stock' | 'permanent'
    endsAt?: string | null
    includeText?: string
    excludeTerms?: string[]
  }
  match_status: string
  match_confidence: number
  matched_product_id: number | null
  matched_brand_id: number | null
  matched_product_ids: number[]
  warnings: ImportWarning[]
  resolution: Record<string, unknown>
  approved: boolean
}

interface SimpleProduct {
  id: number
  sku: string
  barcode: string | null
  name: string
  price: number
  base_price: number | null
  stock_qty: number
  brand_id: number | null
  category?: { pet_type: string | null } | null
}

interface SimpleBrand {
  id: number
  name: string
}

const WARNING_BADGE_LABELS: Record<string, string> = {
  question_marks: '???',
  missing_year: 'Рік?',
  unit_weight_mismatch: 'ваг/шт',
  mixed_script: 'кир/лат',
  price_jump_high: '±30%+',
  duplicate_barcode: 'Дублікат',
  invalid_ean: 'EAN?',
  missing_price: 'Немає ціни',
  promo_overlap: 'Перетин',
  typo_detected: 'Опечатка',
  ambiguous_match: 'Неоднозначно',
  unmatched: 'Немає в БД',
  expired_date: 'Минула дата',
}

export function ImportWorkbench() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const batchId = searchParams.get('batch')
  const modeParam = searchParams.get('mode')
  const fromParam = searchParams.get('from')

  const [conflictMode, setConflictMode] = useState<ConflictMode>('highest_discount')
  const [roundingMode, setRoundingMode] = useState<RoundingMode>('integer')
  const [createNewAsDrafts, setCreateNewAsDrafts] = useState(modeParam === 'price_list')
  const [forcedKind, setForcedKind] = useState<'auto' | 'price_list' | 'promotions'>(
    modeParam === 'price_list' ? 'price_list' : modeParam === 'promotions' ? 'promotions' : 'auto'
  )
  const [pasteText, setPasteText] = useState('')
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [batch, setBatch] = useState<BatchData | null>(null)
  const [rows, setRows] = useState<BatchRow[]>([])
  const [products, setProducts] = useState<SimpleProduct[]>([])
  const [brands, setBrands] = useState<SimpleBrand[]>([])
  const [loadingBatch, setLoadingBatch] = useState(false)
  const [filterTab, setFilterTab] = useState<'review' | 'conflicts' | 'ready' | 'unmatched' | 'all'>('review')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saveAliasMap, setSaveAliasMap] = useState<Record<number, boolean>>({})
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const brandById = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands])
  const returnTarget = resolveImportReturnTarget({
    from: fromParam,
    mode: modeParam,
    batchKind: batch?.kind ?? null,
  })
  const resetImportHref = buildImportHref({ mode: modeParam, from: fromParam })

  async function loadBatch(id: string) {
    setLoadingBatch(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/imports/${id}`)
      const json = (await res.json()) as {
        batch?: BatchData
        rows?: BatchRow[]
        products?: SimpleProduct[]
        brands?: SimpleBrand[]
        error?: string
      }
      if (!res.ok || !json.batch) {
        throw new Error(json.error ?? 'Не вдалося завантажити чернетку')
      }
      setBatch(json.batch)
      setRows(json.rows ?? [])
      setProducts(json.products ?? [])
      setBrands(json.brands ?? [])
      setCreateNewAsDrafts(Boolean(json.batch.default_options?.createNewAsDrafts))
      const needsRev = json.batch.summary?.needsReview ?? 0
      const conf = json.batch.summary?.conflicts ?? 0
      setFilterTab(needsRev > 0 ? 'review' : conf > 0 ? 'conflicts' : 'all')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка завантаження')
    } finally {
      setLoadingBatch(false)
    }
  }

  useEffect(() => {
    if (!batchId) return
    let cancelled = false

    fetch(`/api/admin/imports/${batchId}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          batch?: BatchData
          rows?: BatchRow[]
          products?: SimpleProduct[]
          brands?: SimpleBrand[]
          error?: string
        }
        if (cancelled) return
        if (!res.ok || !json.batch) {
          throw new Error(json.error ?? 'Не вдалося завантажити чернетку')
        }
        setBatch(json.batch)
        setRows(json.rows ?? [])
        setProducts(json.products ?? [])
        setBrands(json.brands ?? [])
        setCreateNewAsDrafts(Boolean(json.batch.default_options?.createNewAsDrafts))
        const needsRev = json.batch.summary?.needsReview ?? 0
        const conf = json.batch.summary?.conflicts ?? 0
        setFilterTab(needsRev > 0 ? 'review' : conf > 0 ? 'conflicts' : 'all')
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Помилка завантаження')
      })
      .finally(() => {
        if (!cancelled) setLoadingBatch(false)
      })

    return () => {
      cancelled = true
    }
  }, [batchId])

  async function uploadFile(file: File) {
    setUploading(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      if (forcedKind !== 'auto') fd.append('kind', forcedKind)
      fd.append(
        'options',
        JSON.stringify({ conflictMode, roundingMode, createNewAsDrafts })
      )

      const res = await fetch('/api/admin/imports/parse', { method: 'POST', body: fd })
      const json = (await res.json()) as { batchId?: string; error?: string }
      if (!res.ok || !json.batchId) {
        throw new Error(json.error ?? 'Помилка розбору файлу')
      }
      router.push(
        buildImportHref({
          batch: json.batchId,
          mode: forcedKind !== 'auto' ? forcedKind : modeParam,
          from: fromParam,
        })
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка завантаження')
    } finally {
      setUploading(false)
    }
  }

  async function submitText() {
    if (!pasteText.trim()) {
      setError('Вставте текст акцій')
      return
    }
    setUploading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/imports/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: pasteText,
          options: { conflictMode, roundingMode, createNewAsDrafts },
        }),
      })
      const json = (await res.json()) as { batchId?: string; error?: string }
      if (!res.ok || !json.batchId) {
        throw new Error(json.error ?? 'Помилка розбору тексту')
      }
      router.push(
        buildImportHref({
          batch: json.batchId,
          mode: modeParam,
          from: fromParam,
        })
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка розбору тексту')
    } finally {
      setUploading(false)
    }
  }

  async function patchRows(payload: Record<string, unknown>) {
    if (!batch) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/imports/${batch.id}/rows`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error ?? 'Помилка збереження')
      await loadBatch(batch.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка збереження')
    } finally {
      setBusy(false)
    }
  }

  async function handlePublish() {
    if (!batch) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/imports/${batch.id}/publish`, { method: 'POST' })
      const json = (await res.json()) as {
        error?: string
        result?: { updated?: number; created?: number; skipped?: number }
        classificationWarning?: string
      }
      if (!res.ok) throw new Error(json.error ?? 'Помилка публікації')
      setConfirmOpen(false)
      setStatusMessage(
        `Опубліковано! Оновлено товарів: ${json.result?.updated ?? 0}, створено: ${json.result?.created ?? 0}, пропущено: ${json.result?.skipped ?? 0}.${json.classificationWarning ? " " + json.classificationWarning : ""}`
      )
      await loadBatch(batch.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка публікації')
    } finally {
      setBusy(false)
    }
  }

  async function handleRollback() {
    if (!batch) return
    if (!window.confirm('Відкотити цей імпорт? Усі зміни цін і створені акції повернуться назад.')) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/imports/${batch.id}/rollback`, { method: 'POST' })
      const json = (await res.json()) as { error?: string; result?: { restored_products?: number; archived_promotions?: number } }
      if (!res.ok) throw new Error(json.error ?? 'Помилка відкату')
      setStatusMessage(
        `Імпорт відкочено! Відновлено товарів: ${json.result?.restored_products ?? 0}, архівовано акцій: ${json.result?.archived_promotions ?? 0}.`
      )
      await loadBatch(batch.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка відкату')
    } finally {
      setBusy(false)
    }
  }

  async function handleQuickCreateBrand(row: BatchRow, suggestedName: string) {
    const input = window.prompt('Назва нового бренду:', suggestedName)
    if (!input || !input.trim()) return
    setBusy(true)
    setError(null)
    try {
      const created = await createBrand({
        name: input.trim(),
        aliases: suggestedName.toLowerCase() !== input.trim().toLowerCase() ? [suggestedName] : [],
      })
      await patchRows({
        rows: [
          {
            id: row.id,
            matched_brand_id: created.id,
          },
        ],
      })
      setStatusMessage(`Створено бренд «${created.name}» і привʼязано до рядка.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка створення бренду')
    } finally {
      setBusy(false)
    }
  }

  async function handleDiscard() {
    if (!batch) return
    if (!window.confirm('Видалити цю чернетку? Бойовий каталог не буде змінено.')) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/imports/${batch.id}`, { method: 'DELETE' })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(json.error ?? 'Помилка видалення чернетки')
      router.push(resetImportHref)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка видалення чернетки')
    } finally {
      setBusy(false)
    }
  }

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      const warns = r.warnings ?? []
      const hasConflict = warns.some((w) => ['promo_overlap', 'duplicate_barcode', 'price_jump_high'].includes(w.code))
      const hasBlocking = warns.some((w) => w.severity === 'blocking' || w.code === 'unit_weight_mismatch')

      if (filterTab === 'review' && !(hasBlocking || r.match_status === 'ambiguous' || (!r.approved && r.match_status !== 'unmatched'))) {
        return false
      }
      if (filterTab === 'conflicts' && !(hasConflict || r.match_status === 'conflict')) {
        return false
      }
      if (filterTab === 'ready' && !(r.approved && !hasBlocking && !hasConflict)) {
        return false
      }
      if (filterTab === 'unmatched' && r.match_status !== 'unmatched') {
        return false
      }
      if (q) {
        const hay = `${r.raw_data?.text ?? ''} ${r.parsed_data?.barcode ?? ''} ${r.parsed_data?.blockTitle ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rows, filterTab, search])

  const approvedCount = rows.filter((r) => r.approved).length

  if (!batchId) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href={returnTarget.href} />}
            className="gap-1.5"
          >
            <ArrowLeft size={14} />
            {returnTarget.label}
          </Button>
          <h1 className="text-2xl font-bold">
            {modeParam === 'price_list' ? 'Імпорт прайс-листа' : 'Імпорт прайс-листа та акцій'}
          </h1>
        </div>

        <p className="max-w-2xl text-sm text-muted-foreground">
          Перетягніть файл `.xlsx` або вставте текст з Telegram/Viber. Завантаження{' '}
          <strong>НЕ змінює бойові ціни</strong> — усе спочатку потрапляє в чернетку на вашу перевірку.
        </p>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Параметри розбору</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Тип файлу</label>
              <select
                value={forcedKind}
                onChange={(e) => setForcedKind(e.target.value as typeof forcedKind)}
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
              >
                <option value="auto">Автовизначення</option>
                <option value="price_list">Прайс-лист (1C / ВетАптека)</option>
                <option value="promotions">Файл акцій</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Конфлікти акцій</label>
              <select
                value={conflictMode}
                onChange={(e) => setConflictMode(e.target.value as ConflictMode)}
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
              >
                <option value="highest_discount">Найвища знижка (без сумування)</option>
                <option value="specific_priority">Товар важливіший за бренд</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Округлення цін</label>
              <select
                value={roundingMode}
                onChange={(e) => setRoundingMode(e.target.value as RoundingMode)}
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
              >
                <option value="integer">До цілої гривні</option>
                <option value="half_uah">До 0,50 грн</option>
                <option value="exact">Точно до копійок</option>
              </select>
            </div>
            <label className="flex items-end gap-2 pb-1 text-sm">
              <input
                type="checkbox"
                checked={createNewAsDrafts}
                onChange={(e) => setCreateNewAsDrafts(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Нові товари створювати як чернетки (приховані)</span>
            </label>
          </CardContent>
        </Card>

        <Tabs defaultValue="file">
          <TabsList>
            <TabsTrigger value="file" className="gap-1.5">
              <FileSpreadsheet size={14} />
              Файл Excel (.xlsx)
            </TabsTrigger>
            <TabsTrigger value="text" className="gap-1.5">
              <ClipboardPaste size={14} />
              Вставити текст
            </TabsTrigger>
          </TabsList>

          <TabsContent value="file" className="pt-4">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                const file = e.dataTransfer.files?.[0]
                if (file) uploadFile(file)
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-12 text-center transition-colors ${
                dragging ? 'border-amber-500 bg-amber-50/60' : 'border-muted-foreground/30 hover:border-muted-foreground/60'
              }`}
            >
              <Upload size={36} className="mb-3 text-muted-foreground" />
              <p className="text-base font-medium">
                {uploading ? 'Розбираємо файл і зіставляємо товари…' : 'Перетягніть прайс-лист або файл АКЦІЇ (.xlsx) сюди'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Автоматично розпізнає кольори груп 1C, EAN-13, виключення «окрім ...», «до закінчення залишків» та «???»
              </p>
              <label className="mt-4">
                <input
                  type="file"
                  accept=".xlsx"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) uploadFile(file)
                  }}
                />
                <Button type="button" variant="outline" disabled={uploading} onClick={(e) => {
                  const input = e.currentTarget.parentElement?.querySelector('input[type="file"]') as HTMLInputElement | null
                  input?.click()
                }}>
                  Обрати файл .xlsx
                </Button>
              </label>
            </div>
          </TabsContent>

          <TabsContent value="text" className="space-y-3 pt-4">
            <Textarea
              rows={10}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`15% до 10.03\nВІСКАС пауч (окрім домашня птиця соус, яловичина соус)\n\n40% до закінчення залишків\nПЕТІМПЕКС\n\n10% на постійній основі\nФАРМІНА`}
              className="font-mono text-xs"
            />
            <Button onClick={submitText} disabled={uploading}>
              {uploading ? 'Розбираємо…' : 'Розібрати і перейти до перевірки'}
            </Button>
          </TabsContent>
        </Tabs>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href={returnTarget.href} />}
            className="gap-1.5"
          >
            <ArrowLeft size={14} />
            {returnTarget.shortLabel}
          </Button>
          <div>
            <h1 className="text-xl font-bold">
              Перевірка імпорту: {batch?.filename ?? '…'}
            </h1>
            {batch && (
              <p className="text-xs text-muted-foreground">
                Тип: {batch.kind === 'price_list' ? 'Прайс-лист' : batch.kind === 'text_paste' ? 'Вставка тексту' : 'Файл акцій'}
                {batch.source_date ? ` · Дата прайсу: ${batch.source_date}` : ''}
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {batch?.status === 'draft' && (
            <Button variant="outline" size="sm" onClick={handleDiscard} disabled={busy} className="gap-1.5">
              <Trash2 size={14} />
              Видалити чернетку
            </Button>
          )}
          {batch?.status === 'published' && (
            <Button variant="destructive" size="sm" onClick={handleRollback} disabled={busy} className="gap-1.5">
              <RotateCcw size={14} />
              Відкотити цей імпорт
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={resetImportHref} />}
          >
            Новий імпорт
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            {statusMessage}
          </span>
          <Link href={returnTarget.href} className="font-medium underline">
            {returnTarget.ctaLabel} →
          </Link>
        </div>
      )}

      {batch?.summary?.fileWarnings && batch.summary.fileWarnings.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          {batch.summary.fileWarnings.map((w, i) => (
            <div key={i} className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {loadingBatch && !batch ? (
        <p className="text-sm text-muted-foreground">Завантаження чернетки…</p>
      ) : batch ? (
        <>
          <div className="grid gap-3 sm:grid-cols-5">
            <Card size="sm">
              <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Всього рядків</CardTitle></CardHeader>
              <CardContent className="text-xl font-bold">{batch.summary.total ?? 0}</CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="pb-1"><CardTitle className="text-xs text-emerald-700">Готові</CardTitle></CardHeader>
              <CardContent className="text-xl font-bold text-emerald-700">{batch.summary.ready ?? 0}</CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="pb-1"><CardTitle className="text-xs text-amber-700">Потребують перевірки</CardTitle></CardHeader>
              <CardContent className="text-xl font-bold text-amber-700">{batch.summary.needsReview ?? 0}</CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="pb-1"><CardTitle className="text-xs text-destructive">Конфлікти</CardTitle></CardHeader>
              <CardContent className="text-xl font-bold text-destructive">{batch.summary.conflicts ?? 0}</CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground">Не знайдено</CardTitle></CardHeader>
              <CardContent className="text-xl font-bold">{batch.summary.unmatched ?? 0}</CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'review', label: 'Перевірити' },
                { key: 'conflicts', label: 'Конфлікти' },
                { key: 'ready', label: 'Готові' },
                { key: 'unmatched', label: 'Не знайдено' },
                { key: 'all', label: `Усі (${rows.length})` },
              ].map((t) => (
                <Button
                  key={t.key}
                  size="sm"
                  variant={filterTab === t.key ? 'default' : 'outline'}
                  onClick={() => setFilterTab(t.key as typeof filterTab)}
                >
                  {t.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Пошук рядка або EAN…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-52"
              />
              {batch.status === 'draft' && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => patchRows({ bulkAction: 'approve_ready' })}
                  >
                    Затвердити готові
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => patchRows({ bulkAction: 'skip_question_marks' })}
                  >
                    Зняти всі «???»
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => patchRows({ bulkAction: 'unapprove_all' })}
                  >
                    Зняти все
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 text-center">Ок</TableHead>
                  <TableHead>Оригінал з файлу</TableHead>
                  <TableHead>Зіставлення в БД</TableHead>
                  <TableHead>Зміна / Умова</TableHead>
                  <TableHead>Попередження</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                      У цій вкладці немає рядків.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row) => {
                    const matchedProd = row.matched_product_id ? productById.get(row.matched_product_id) : null
                    const matchedBrand = row.matched_brand_id ? brandById.get(row.matched_brand_id) : null
                    const inferred = row.parsed_data.petInference ?? inferPetType(row.parsed_data.name, row.parsed_data.group)
                    const storedPet = Object.prototype.hasOwnProperty.call(row.resolution ?? {}, 'pet_type')
                      ? row.resolution?.pet_type : inferred.petType
                    const selectedPet = matchedProd
                      ? isPetType(matchedProd.category?.pet_type) ? matchedProd.category.pet_type : ''
                      : isPetType(storedPet) ? storedPet : ''
                    const isDraft = batch.status === 'draft'
                    const hasMissingYear = row.warnings.some((w) => w.code === 'missing_year')
                    const currentEndsAt =
                      (row.resolution?.ends_at as string | undefined) ?? row.parsed_data?.endsAt ?? ''

                    return (
                      <TableRow key={row.id} className={!row.approved ? 'bg-muted/20' : undefined}>
                        <TableCell className="text-center">
                          <input
                            type="checkbox"
                            checked={row.approved}
                            disabled={!isDraft || busy}
                            onChange={(e) =>
                              patchRows({ rows: [{ id: row.id, approved: e.target.checked }] })
                            }
                            className="h-4 w-4"
                          />
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="text-xs font-medium leading-snug">
                            {row.raw_data?.text ?? row.parsed_data?.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                            <span>Рядок {row.row_index}</span>
                            {row.parsed_data?.barcode && (
                              <span className="font-mono">{row.parsed_data.barcode}</span>
                            )}
                            {row.parsed_data?.unit && <span>{row.parsed_data.unit}</span>}
                            {row.parsed_data?.excludeTerms && row.parsed_data.excludeTerms.length > 0 && (
                              <span className="text-amber-700">
                                окрім: {row.parsed_data.excludeTerms.join(', ')}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="min-w-60 space-y-1.5">
                          {batch.kind === 'price_list' && (
                            <div className="space-y-1 pb-1">
                              <label className="block text-[11px] font-medium text-muted-foreground" htmlFor={`pet-${row.id}`}>Для кого</label>
                              <select
                                id={`pet-${row.id}`}
                                value={selectedPet}
                                disabled={!isDraft || busy || Boolean(matchedProd)}
                                onChange={(e) => patchRows({ rows: [{ id: row.id, resolution: { pet_type: e.target.value || null } }] })}
                                className="flex h-7 w-full rounded border border-input bg-background px-1.5 text-xs"
                              >
                                <option value="">— Не визначено —</option>
                                {PET_TYPE_OPTIONS.map((pet) => <option key={pet.value} value={pet.value}>{pet.label}</option>)}
                              </select>
                              {matchedProd ? (
                                <span className="block text-[11px] text-muted-foreground">Категорія наявного товару не змінюється.</span>
                              ) : !selectedPet && inferred.candidates.length > 1 ? (
                                <span className="block text-[11px] text-amber-700">Кілька видів: уточніть вручну.</span>
                              ) : (
                                <span className="block text-[11px] text-muted-foreground">{selectedPet ? 'Можна уточнити перед створенням товару.' : 'Виберіть, якщо відомо.'}</span>
                              )}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <Badge variant={row.match_status === 'exact' || row.match_status === 'alias' ? 'default' : row.match_status === 'unmatched' ? 'outline' : 'secondary'}>
                              {row.match_status} {Math.round(Number(row.match_confidence) * 100)}%
                            </Badge>
                            {matchedBrand && !matchedProd && (
                              <span className="text-xs font-medium">
                                Бренд: {matchedBrand.name} ({row.matched_product_ids?.length ?? 0} тов.)
                              </span>
                            )}
                            {isDraft && !matchedBrand && (row.parsed_data?.brandLabel || row.parsed_data?.brandHint) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={busy}
                                onClick={() =>
                                  handleQuickCreateBrand(
                                    row,
                                    row.parsed_data.brandLabel ?? row.parsed_data.brandHint ?? ''
                                  )
                                }
                              >
                                + Бренд «{row.parsed_data.brandLabel ?? row.parsed_data.brandHint}»
                              </Button>
                            )}
                          </div>
                          {isDraft && (
                            <div className="space-y-1">
                              <select
                                value={row.matched_product_id ?? ''}
                                disabled={busy}
                                onChange={(e) => {
                                  const nextProdId = e.target.value ? Number(e.target.value) : null
                                  patchRows({
                                    rows: [
                                      {
                                        id: row.id,
                                        matched_product_id: nextProdId,
                                        approved: nextProdId !== null,
                                        saveAlias: Boolean(saveAliasMap[row.id]),
                                      },
                                    ],
                                  })
                                }}
                                className="flex h-7 w-full rounded border border-input bg-background px-1.5 text-xs"
                              >
                                <option value="">
                                  {matchedBrand ? `— Весь бренд (${matchedBrand.name}) —` : '— Оберіть товар —'}
                                </option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({p.sku})
                                  </option>
                                ))}
                              </select>
                              <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                <input
                                  type="checkbox"
                                  checked={Boolean(saveAliasMap[row.id])}
                                  onChange={(e) =>
                                    setSaveAliasMap((prev) => ({ ...prev, [row.id]: e.target.checked }))
                                  }
                                />
                                Запам&apos;ятати зіставлення
                              </label>
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {batch.kind === 'price_list' ? (
                            <div>
                              {matchedProd && (
                                <span className="text-muted-foreground line-through mr-1.5">
                                  {formatPrice(matchedProd.base_price ?? matchedProd.price)}
                                </span>
                              )}
                              <span className="font-semibold">
                                {row.parsed_data?.price ? formatPrice(row.parsed_data.price) : '—'}
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <Badge variant="destructive">-{row.parsed_data?.discountPercent}%</Badge>
                              <div className="text-[11px] text-muted-foreground">
                                {row.parsed_data?.endCondition === 'permanent'
                                  ? 'Постійна'
                                  : row.parsed_data?.endCondition === 'while_in_stock'
                                    ? 'До залишків'
                                    : currentEndsAt
                                      ? `До ${new Date(currentEndsAt).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' })}`
                                      : 'Без дати'}
                              </div>
                              {isDraft && hasMissingYear && (
                                <Input
                                  type="date"
                                  className="h-7 w-36 text-xs"
                                  value={currentEndsAt ? currentEndsAt.slice(0, 10) : ''}
                                  onChange={(e) => {
                                    if (!e.target.value) return
                                    patchRows({
                                      rows: [
                                        {
                                          id: row.id,
                                          resolution: { ends_at: kyivEndOfDayFromInput(e.target.value) },
                                        },
                                      ],
                                    })
                                  }}
                                />
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {(row.warnings ?? []).map((w, i) => (
                              <Badge
                                key={i}
                                variant={w.severity === 'blocking' ? 'destructive' : w.severity === 'warning' ? 'secondary' : 'outline'}
                                title={w.message}
                              >
                                {WARNING_BADGE_LABELS[w.code] ?? w.code}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {batch.status === 'draft' && (
            <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 px-6 py-3 shadow-lg backdrop-blur">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  Затверджено до публікації:{' '}
                  <strong className="text-base">{approvedCount}</strong> із {batch.summary.total ?? 0} рядків
                  {batch.kind === 'price_list' && (
                    <label className="ml-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={createNewAsDrafts}
                        onChange={(e) => {
                          setCreateNewAsDrafts(e.target.checked)
                          patchRows({ defaultOptions: { createNewAsDrafts: e.target.checked } })
                        }}
                      />
                      Створювати нові як чернетки
                    </label>
                  )}
                </div>
                <Button
                  size="lg"
                  disabled={busy || approvedCount === 0}
                  onClick={() => setConfirmOpen(true)}
                >
                  Опублікувати затверджені ({approvedCount})
                </Button>
              </div>
            </div>
          )}

          {confirmOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl space-y-4">
                <h2 className="text-lg font-semibold">Підтвердження публікації</h2>
                <p className="text-sm text-muted-foreground">
                  Буде атомарно застосовано <strong>{approvedCount}</strong> затверджених рядків.
                  Перед записом збережеться повний знімок для відкату в 1 клік.
                </p>
                <div className="rounded-lg bg-muted/50 p-3 text-xs space-y-1">
                  <div>Файл: {batch.filename}</div>
                  <div>Пропущено: {(batch.summary.total ?? 0) - approvedCount} рядків</div>
                  <div>Режим конфліктів: {batch.default_options?.conflictMode === 'specific_priority' ? 'Товар > Бренд' : 'Найвища знижка'}</div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={busy}>
                    Скасувати
                  </Button>
                  <Button onClick={handlePublish} disabled={busy}>
                    {busy ? 'Публікація…' : 'Так, опублікувати'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
