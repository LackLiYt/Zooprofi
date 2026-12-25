'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Archive,
  ClipboardPaste,
  Clock,
  FileSpreadsheet,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminTableRow } from '@/components/admin/admin-table-row'
import { PromotionDrawer } from '@/components/admin/promotion-drawer'
import { TextPasteModal } from '@/components/admin/text-paste-modal'
import { formatPrice, kyivEndOfDayFromInput } from '@/lib/format'
import {
  extendPromotionDate,
  runPromotionExpirationCheck,
  updatePromotionStatus,
  type ImportBatchSummaryRow,
  type PromotionCampaignRow,
} from '@/lib/admin/promotion-actions'

interface ProductRow {
  id: number
  sku: string
  barcode?: string | null
  name: string
  slug: string
  price: number
  base_price?: number | null
  compare_at_price: number | null
  stock_qty: number
  is_active: boolean
  active_promotion_id?: number | null
}

interface Props {
  migrationPending?: boolean
  campaigns: PromotionCampaignRow[]
  products: ProductRow[]
  brands: Array<{ id: number; name: string }>
  categories: Array<{ id: number; name: string }>
  batches: ImportBatchSummaryRow[]
}

const STATUS_BADGE: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  active: { label: 'Активна', variant: 'default' },
  paused: { label: 'Пауза', variant: 'secondary' },
  expired: { label: 'Завершена', variant: 'outline' },
  archived: { label: 'Архів', variant: 'outline' },
  draft: { label: 'Чернетка', variant: 'secondary' },
  published: { label: 'Опубліковано', variant: 'default' },
  rolled_back: { label: 'Відкочено', variant: 'destructive' },
}

const SOURCE_LABEL: Record<string, string> = {
  manual: 'Вручну',
  excel_import: 'Excel',
  text_paste: 'Текст',
  price_list: 'Прайс-лист',
  promotions: 'Файл акцій',
}

function formatEndCondition(c: PromotionCampaignRow) {
  if (c.end_condition === 'permanent') return 'Постійна'
  if (c.end_condition === 'while_in_stock') return 'До закінчення залишків'
  if (c.ends_at) {
    return `До ${new Date(c.ends_at).toLocaleDateString('uk-UA', { timeZone: 'Europe/Kyiv' })}`
  }
  return '—'
}

export function PromotionsDashboard({
  migrationPending,
  campaigns,
  products,
  brands,
  categories,
  batches,
}: Props) {
  const router = useRouter()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [renderedAtMs] = useState<number>(() => Date.now())

  const onSale = products.filter(
    (p) => p.compare_at_price != null && p.compare_at_price > p.price
  )
  const campaignById = new Map(campaigns.map((c) => [c.id, c]))

  async function handleStatus(id: number, status: 'active' | 'paused' | 'archived') {
    setBusyId(`promo-${id}`)
    setMessage(null)
    try {
      await updatePromotionStatus(id, status)
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка')
    } finally {
      setBusyId(null)
    }
  }

  async function handleExtend(id: number) {
    const input = window.prompt('Нова дата закінчення (РРРР-ММ-ДД):', '2027-03-31')
    if (!input) return
    setBusyId(`promo-${id}`)
    try {
      const endIso = kyivEndOfDayFromInput(input.trim())
      await extendPromotionDate(id, endIso)
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCheckExpired() {
    setBusyId('cron-check')
    setMessage(null)
    try {
      const res = (await runPromotionExpirationCheck()) as {
        expired_count?: number
        recomputed_products?: number
      }
      setMessage(
        `Перевірку виконано: завершено акцій ${res?.expired_count ?? 0}, оновлено товарів ${res?.recomputed_products ?? 0}.`
      )
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка перевірки термінів')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRollback(batchId: string) {
    if (!window.confirm('Відкотити цей імпорт? Ціни та створені акції повернуться до попереднього стану.')) {
      return
    }
    setBusyId(`batch-${batchId}`)
    try {
      const res = await fetch(`/api/admin/imports/${batchId}/rollback`, { method: 'POST' })
      const json = (await res.json()) as { error?: string; result?: { restored_products?: number; archived_promotions?: number } }
      if (!res.ok) throw new Error(json.error ?? 'Помилка відкату')
      setMessage(
        `Імпорт відкочено: відновлено товарів ${json.result?.restored_products ?? 0}, архівовано акцій ${json.result?.archived_promotions ?? 0}.`
      )
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка відкату')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Акції</h1>
          <p className="text-sm text-muted-foreground">
            Кампанії, імпорт прайс-листів і списків акцій через перевірку та відкат у 1 клік.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={migrationPending || busyId === 'cron-check'}
            onClick={handleCheckExpired}
            className="gap-1.5"
          >
            <RefreshCw size={14} className={busyId === 'cron-check' ? 'animate-spin' : undefined} />
            Перевірити терміни
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={migrationPending}
            onClick={() => setPasteOpen(true)}
            className="gap-1.5"
          >
            <ClipboardPaste size={14} />
            Вставити текст
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/admin/promotions/import?from=/admin/promotions" />}
            className="gap-1.5"
          >
            <FileSpreadsheet size={14} />
            Імпорт .xlsx
          </Button>
          <Button
            size="sm"
            disabled={migrationPending}
            onClick={() => setDrawerOpen(true)}
            className="gap-1.5"
          >
            <Plus size={14} />
            Нова акція
          </Button>
        </div>
      </div>

      {migrationPending && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Очікує застосування SQL-міграція:</strong>{' '}
          <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
            supabase/migrations/20261223000001_promotions_and_imports.sql
          </code>
          . Поки міграцію не застосовано в Supabase, нижче працює звичний список товарів зі знижкою.
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card size="sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">Активні кампанії</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {campaigns.filter((c) => c.status === 'active').length}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">Товарів зі знижкою</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{onSale.length}</CardContent>
        </Card>
        <Card size="sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">Чернетки імпорту</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {batches.filter((b) => b.status === 'draft').length}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground">Опубліковані імпорти</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {batches.filter((b) => b.status === 'published').length}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={migrationPending ? 'products' : 'campaigns'}>
        <TabsList>
          <TabsTrigger value="campaigns">Кампанії ({campaigns.length})</TabsTrigger>
          <TabsTrigger value="products">Товари зі знижкою ({onSale.length})</TabsTrigger>
          <TabsTrigger value="imports">Історія імпортів ({batches.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="campaigns" className="pt-4">
          {campaigns.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Кампаній ще немає. Створіть першу кнопкою «Нова акція», вставте текст з Viber/Telegram або завантажте файл `.xlsx`.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Назва</TableHead>
                  <TableHead className="text-center">Знижка</TableHead>
                  <TableHead>Умова</TableHead>
                  <TableHead className="text-center">Товарів</TableHead>
                  <TableHead>Статус</TableHead>
                  <TableHead>Джерело</TableHead>
                  <TableHead className="text-right">Дії</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((c) => {
                  const st = STATUS_BADGE[c.status] ?? { label: c.status, variant: 'outline' as const }
                  const isBusy = busyId === `promo-${c.id}`
                  return (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="font-medium">{c.title}</div>
                        <div className="text-xs text-muted-foreground">
                          Правил: {c.rules_count}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="destructive">-{c.discount_percent}%</Badge>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatEndCondition(c)}
                      </TableCell>
                      <TableCell className="text-center font-medium tabular-nums">
                        {c.affected_products_count}
                      </TableCell>
                      <TableCell>
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{SOURCE_LABEL[c.source] ?? c.source}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1.5">
                          {c.status === 'active' ? (
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={isBusy}
                              onClick={() => handleStatus(c.id, 'paused')}
                              title="Поставити на паузу"
                            >
                              <Pause size={12} />
                            </Button>
                          ) : c.status !== 'archived' &&
                            !(
                              c.end_condition === 'date' &&
                              c.ends_at &&
                              new Date(c.ends_at).getTime() <= renderedAtMs
                            ) ? (
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={isBusy}
                              onClick={() => handleStatus(c.id, 'active')}
                              title="Активувати"
                            >
                              <Play size={12} />
                            </Button>
                          ) : null}
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={isBusy}
                            onClick={() => handleExtend(c.id)}
                            title="Продовжити дату"
                          >
                            <Clock size={12} />
                          </Button>
                          {c.status !== 'archived' && (
                            <Button
                              variant="outline"
                              size="xs"
                              disabled={isBusy}
                              onClick={() => handleStatus(c.id, 'archived')}
                              title="Архівувати"
                            >
                              <Archive size={12} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="products" className="pt-4">
          {onSale.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Товарів зі знижкою немає. Створіть кампанію або імпортуйте файл акцій.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Назва</TableHead>
                  <TableHead>Кампанія</TableHead>
                  <TableHead className="text-right">Ціна</TableHead>
                  <TableHead className="text-right">Базова / стара</TableHead>
                  <TableHead className="text-center">Знижка</TableHead>
                  <TableHead className="text-center">Залишок</TableHead>
                  <TableHead>Дії</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {onSale.map((p) => {
                  const base = p.compare_at_price ?? p.base_price ?? p.price
                  const sale = base > p.price ? Math.round(((base - p.price) / base) * 100) : null
                  const camp = p.active_promotion_id ? campaignById.get(p.active_promotion_id) : null
                  return (
                    <AdminTableRow key={p.id} href={`/admin/products/${p.id}`}>
                      <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                      <TableCell>
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {p.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        {camp ? (
                          <Badge variant="secondary">{camp.title}</Badge>
                        ) : (
                          <span className="text-muted-foreground">Ручна</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap font-medium">
                        {formatPrice(p.price)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap text-muted-foreground line-through">
                        {formatPrice(base)}
                      </TableCell>
                      <TableCell className="text-center">
                        {sale && <Badge variant="destructive">-{sale}%</Badge>}
                      </TableCell>
                      <TableCell className="text-center">{p.stock_qty}</TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          nativeButton={false}
                          render={<Link href={`/admin/products/${p.id}`} />}
                        >
                          Редагувати
                        </Button>
                      </TableCell>
                    </AdminTableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="imports" className="pt-4">
          {batches.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              Імпортів ще не було. Перейдіть на{' '}
              <Link href="/admin/promotions/import?from=/admin/promotions" className="font-medium text-primary underline">
                Імпорт прайсу та акцій
              </Link>
              .
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Дата</TableHead>
                  <TableHead>Тип</TableHead>
                  <TableHead>Файл / джерело</TableHead>
                  <TableHead>Статус</TableHead>
                  <TableHead className="text-center">Підсумок</TableHead>
                  <TableHead className="text-right">Дії</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => {
                  const st = STATUS_BADGE[b.status] ?? { label: b.status, variant: 'outline' as const }
                  const sum = b.summary ?? {}
                  return (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(b.created_at).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' })}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{SOURCE_LABEL[b.kind] ?? b.kind}</Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {b.filename ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground whitespace-nowrap">
                        {b.status === 'draft'
                          ? `${String(sum.total ?? 0)} рядків (${String(sum.approved ?? 0)} затв.)`
                          : `Оновл.: ${String(sum.published_updated ?? 0)}, Створен.: ${String(sum.published_created ?? 0)}`}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {b.status === 'draft' && (
                            <Button
                              variant="outline"
                              size="xs"
                              nativeButton={false}
                              render={<Link href={`/admin/promotions/import?batch=${b.id}&from=/admin/promotions`} />}
                            >
                              Перевірити
                            </Button>
                          )}
                          {b.status === 'published' && (
                            <Button
                              variant="destructive"
                              size="xs"
                              disabled={busyId === `batch-${b.id}`}
                              onClick={() => handleRollback(b.id)}
                              className="gap-1"
                            >
                              <RotateCcw size={12} />
                              Відкотити
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>

      <PromotionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        brands={brands}
        categories={categories}
        products={products}
      />
      <TextPasteModal open={pasteOpen} onClose={() => setPasteOpen(false)} />
    </div>
  )
}
