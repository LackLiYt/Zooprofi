'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, Sparkles, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  createPromotionCampaign,
  previewCampaignMatches,
} from '@/lib/admin/promotion-actions'
import { formatPrice, kyivEndOfDayFromInput } from '@/lib/format'
import type { EndCondition } from '@/lib/imports/types'

interface SimpleOption {
  id: number
  name: string
}

interface SimpleProduct {
  id: number
  sku: string
  name: string
  price: number
  base_price?: number | null
}

interface Props {
  open: boolean
  onClose: () => void
  brands: SimpleOption[]
  categories: SimpleOption[]
  products: SimpleProduct[]
}

const PRESET_PERCENTS = [5, 10, 15, 20, 30, 40, 50]

export function PromotionDrawer({ open, onClose, brands, categories, products }: Props) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [discountPercent, setDiscountPercent] = useState(15)
  const [endCondition, setEndCondition] = useState<EndCondition>('date')
  const [endsAt, setEndsAt] = useState('')
  const [targetType, setTargetType] = useState<'brand' | 'category' | 'product' | 'query_pattern'>('brand')
  const [brandId, setBrandId] = useState<number | null>(null)
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [includeText, setIncludeText] = useState('')
  const [excludeText, setExcludeText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{
    total: number
    conflicts: number
    sample: Array<{ id: number; sku: string; name: string; basePrice: number; hasActivePromo: boolean }>
  } | null>(null)

  const includeTerms = includeText.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
  const excludeTerms = excludeText.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      try {
        const res = await previewCampaignMatches({
          targetType,
          brandId,
          categoryId,
          productIds: selectedProductIds,
          includeTerms,
          excludeTerms,
        })
        setPreview(res)
      } catch {
        setPreview(null)
      }
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetType, brandId, categoryId, selectedProductIds.join(','), includeText, excludeText])

  if (!open) return null

  const filteredProducts = products
    .filter((p) => {
      const q = productSearch.trim().toLowerCase()
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    })
    .slice(0, 40)

  function toggleProduct(id: number) {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  function resetForm() {
    setTitle('')
    setDiscountPercent(15)
    setEndCondition('date')
    setEndsAt('')
    setTargetType('brand')
    setBrandId(null)
    setCategoryId(null)
    setSelectedProductIds([])
    setProductSearch('')
    setIncludeText('')
    setExcludeText('')
    setError(null)
    setPreview(null)
  }

  function handleClose() {
    resetForm()
    onClose()
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (endCondition === 'date' && !endsAt) {
      setError('Оберіть дату закінчення акції')
      return
    }
    if (targetType === 'brand' && !brandId) {
      setError('Оберіть бренд')
      return
    }
    if (targetType === 'category' && !categoryId) {
      setError('Оберіть категорію')
      return
    }
    if (targetType === 'product' && selectedProductIds.length === 0) {
      setError('Оберіть хоча б один товар')
      return
    }
    if (targetType === 'query_pattern' && includeTerms.length === 0) {
      setError('Вкажіть ключові слова для відбору товарів')
      return
    }

    const fallbackTitle =
      targetType === 'brand'
        ? `${brands.find((b) => b.id === brandId)?.name ?? 'Бренд'} -${discountPercent}%`
        : `Акція -${discountPercent}%`

    setBusy(true)
    try {
      await createPromotionCampaign({
        title: title.trim() || fallbackTitle,
        discountPercent,
        endCondition,
        endsAt: endCondition === 'date' ? kyivEndOfDayFromInput(endsAt) : null,
        targetType,
        brandId: targetType === 'brand' || targetType === 'query_pattern' ? brandId : null,
        categoryId: targetType === 'category' || targetType === 'query_pattern' ? categoryId : null,
        productIds: targetType === 'product' ? selectedProductIds : undefined,
        includeTerms,
        excludeTerms,
      })
      resetForm()
      onClose()
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка створення акції')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-amber-500" />
            <h2 className="text-lg font-semibold">Нова акція</h2>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={handleClose} aria-label="Закрити">
            <X size={16} />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium">Назва кампанії</label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Напр., Фарміна -10% (постійна)"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Знижка (%)</label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_PERCENTS.map((pct) => (
                <Button
                  key={pct}
                  type="button"
                  size="sm"
                  variant={discountPercent === pct ? 'default' : 'outline'}
                  onClick={() => setDiscountPercent(pct)}
                >
                  -{pct}%
                </Button>
              ))}
              <Input
                type="number"
                min={1}
                max={95}
                step={0.5}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Number(e.target.value))}
                className="w-20"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Умова завершення</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'date', label: 'До дати' },
                { value: 'while_in_stock', label: 'До залишків' },
                { value: 'permanent', label: 'Постійна' },
              ].map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  variant={endCondition === opt.value ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setEndCondition(opt.value as EndCondition)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
            {endCondition === 'date' && (
              <Input
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                required
              />
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Охоплення</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { value: 'brand', label: 'Бренд' },
                { value: 'category', label: 'Категорія' },
                { value: 'query_pattern', label: 'За назвою' },
                { value: 'product', label: 'Товари' },
              ].map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="sm"
                  variant={targetType === opt.value ? 'default' : 'outline'}
                  onClick={() => setTargetType(opt.value as typeof targetType)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>

            {(targetType === 'brand' || targetType === 'query_pattern') && (
              <select
                value={brandId ?? ''}
                onChange={(e) => setBrandId(e.target.value ? Number(e.target.value) : null)}
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring"
              >
                <option value="">{targetType === 'brand' ? '— Оберіть бренд —' : '— Усі бренди —'}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}

            {(targetType === 'category' || targetType === 'query_pattern') && (
              <select
                value={categoryId ?? ''}
                onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring"
              >
                <option value="">{targetType === 'category' ? '— Оберіть категорію —' : '— Усі категорії —'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}

            {targetType === 'product' && (
              <div className="space-y-2 rounded-lg border p-3">
                <Input
                  placeholder="Пошук за назвою або SKU..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
                <div className="max-h-44 space-y-1 overflow-y-auto">
                  {filteredProducts.map((p) => {
                    const checked = selectedProductIds.includes(p.id)
                    return (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProduct(p.id)}
                          />
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span className="ml-2 shrink-0 text-muted-foreground">
                          {formatPrice(p.base_price ?? p.price)}
                        </span>
                      </label>
                    )
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Обрано: {selectedProductIds.length}
                </p>
              </div>
            )}
          </div>

          {targetType !== 'product' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Містить слова (через кому)</label>
                <Input
                  value={includeText}
                  onChange={(e) => setIncludeText(e.target.value)}
                  placeholder="напр., пауч, ваг"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Окрім (виключення, через кому)</label>
                <Input
                  value={excludeText}
                  onChange={(e) => setExcludeText(e.target.value)}
                  placeholder="домашня птиця соус, яловичина"
                />
              </div>
            </div>
          )}

          {preview && (
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  Застосується до: <span className="text-foreground">{preview.total}</span> товарів
                </span>
                {preview.conflicts > 0 && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertTriangle size={12} />
                    Перетин: {preview.conflicts}
                  </Badge>
                )}
              </div>
              {preview.sample.length > 0 && (
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {preview.sample.slice(0, 6).map((item) => {
                    const newPrice = Math.max(
                      1,
                      Math.round(item.basePrice * (1 - (discountPercent || 0) / 100))
                    )
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{item.name}</span>
                        <span className="shrink-0 font-mono">
                          {formatPrice(item.basePrice)} → {formatPrice(newPrice)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={handleClose} disabled={busy}>
              Скасувати
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Збереження…' : 'Створити акцію'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
