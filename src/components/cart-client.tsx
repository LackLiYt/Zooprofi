'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { useCart, type CartItem } from '@/context/cart'
import { formatPrice } from '@/lib/format'
import {
  calculateCartTotals,
  FREE_SHIPPING_THRESHOLD,
  pluralizeProducts,
} from '@/lib/cart/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProductCard } from '@/components/product-card'

interface RecommendedProduct {
  id: number
  slug: string
  name: string
  price: number
  compare_at_price: number | null
  images: string[]
  stock_qty: number
  currency: string
  brand: { name: string } | null
  sku: string
  avg_rating: number | null
}

interface SuggestedPromo {
  code: string
  discount_type: string
  discount_value: number
  min_order_total: number | null
  description: string | null
  is_personalized: boolean
}

interface CartClientProps {
  recommended: RecommendedProduct[]
  suggestedPromos: SuggestedPromo[]
}

interface ValidationEntry {
  productId: number
  available: boolean
  issue: 'unavailable' | 'out_of_stock' | 'qty_adjusted' | null
  sku?: string
  slug?: string
  name?: string
  price?: number
  compareAtPrice?: number | null
  stockQty: number
  image?: string | null
}

export function CartClient({ recommended, suggestedPromos }: CartClientProps) {
  const {
    state,
    hydrated,
    removeItem,
    updateQty,
    syncItems,
    clearCart,
    appliedPromo,
    setAppliedPromo,
    clearPromo,
  } = useCart()

  const [promoInput, setPromoInput] = useState('')
  const [promoBusy, setPromoBusy] = useState(false)
  const [promoError, setPromoError] = useState('')
  const [clearConfirm, setClearConfirm] = useState(false)
  const [priceNotice, setPriceNotice] = useState<string | null>(null)
  const [issuesById, setIssuesById] = useState<Record<number, ValidationEntry['issue']>>({})
  const validationKeyRef = useRef('')
  const checkoutCtaRef = useRef<HTMLDivElement>(null)
  const [showStickyCheckout, setShowStickyCheckout] = useState(false)
  const hasItems = hydrated && state.items.length > 0

  // Mobile sticky checkout bar: hidden while the summary CTA is in the viewport
  useEffect(() => {
    if (!hasItems) {
      queueMicrotask(() => setShowStickyCheckout(false))
      return
    }
    const target = checkoutCtaRef.current
    if (!target) return
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyCheckout(!entry.isIntersecting),
      { threshold: 0 }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [hasItems])

  // Live stock & price validation against Supabase on load / item set change
  const itemsKey = state.items.map((i) => `${i.productId}:${i.qty}`).join(',')
  useEffect(() => {
    if (!hydrated) return
    if (state.items.length === 0) {
      validationKeyRef.current = ''
      return
    }
    if (validationKeyRef.current === itemsKey) return
    validationKeyRef.current = itemsKey

    let cancelled = false
    fetch('/api/cart/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { items?: ValidationEntry[] } | null) => {
        if (cancelled || !json?.items) return
        const map = new Map(json.items.map((e) => [e.productId, e]))
        const nextIssues: Record<number, ValidationEntry['issue']> = {}
        let changedPrice = false
        let adjustedQty = false
        let needsSync = false

        const updated: CartItem[] = state.items.map((item) => {
          const entry = map.get(item.productId)
          if (!entry) return item
          if (entry.issue) nextIssues[item.productId] = entry.issue
          if (!entry.available) {
            if (item.maxQty !== 0) needsSync = true
            return { ...item, maxQty: 0 }
          }
          const nextPrice = entry.price ?? item.price
          const nextCompare =
            entry.compareAtPrice !== undefined ? entry.compareAtPrice : item.compareAtPrice
          const nextMax = entry.stockQty
          const nextQty = Math.min(item.qty, Math.max(1, nextMax))

          if (Math.abs(nextPrice - item.price) > 0.001) {
            changedPrice = true
            needsSync = true
          }
          if (nextQty !== item.qty) {
            adjustedQty = true
            needsSync = true
          }
          if (
            nextMax !== item.maxQty ||
            nextCompare !== item.compareAtPrice ||
            (entry.image && entry.image !== item.image)
          ) {
            needsSync = true
          }

          return {
            ...item,
            sku: entry.sku ?? item.sku,
            slug: entry.slug ?? item.slug,
            name: entry.name ?? item.name,
            price: nextPrice,
            compareAtPrice: nextCompare,
            image: entry.image ?? item.image,
            maxQty: nextMax,
            qty: nextQty,
          }
        })

        setIssuesById(nextIssues)
        if (needsSync) {
          validationKeyRef.current = updated.map((i) => `${i.productId}:${i.qty}`).join(',')
          syncItems(updated)
        }
        if (changedPrice || adjustedQty) {
          const parts = [
            changedPrice ? 'ціни оновлено до актуальних' : '',
            adjustedQty ? 'кількість обмежено за залишком' : '',
          ].filter(Boolean)
          setPriceNotice(`Кошик актуалізовано: ${parts.join(', ')}.`)
        }
      })
      .catch(() => {
        /* non-blocking */
      })

    return () => {
      cancelled = true
    }
  }, [hydrated, itemsKey, state.items, syncItems])

  async function applyPromoCode(rawCode: string) {
    const code = rawCode.trim().toUpperCase()
    if (!code) {
      setPromoError('Введіть промокод.')
      return
    }
    setPromoBusy(true)
    setPromoError('')
    try {
      const res = await fetch('/api/promos/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        code?: string
        discountAmount?: number
        discountType?: string
        discountValue?: number
        description?: string | null
        isPersonalized?: boolean
      }
      if (!res.ok || !json.ok || !json.code) {
        setPromoError(json.error ?? 'Промокод недійсний.')
        return
      }
      setAppliedPromo({
        code: json.code,
        discountAmount: json.discountAmount ?? 0,
        discountType: json.discountType,
        discountValue: json.discountValue,
        description: json.description ?? null,
        isPersonalized: json.isPersonalized,
      })
      setPromoInput('')
    } catch {
      setPromoError('Помилка перевірки промокоду.')
    } finally {
      setPromoBusy(false)
    }
  }

  // Re-validate applied promo whenever subtotal changes
  const promoCodeRef = appliedPromo?.code
  useEffect(() => {
    if (!hydrated || !promoCodeRef || state.items.length === 0) return
    let cancelled = false
    fetch('/api/promos/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: promoCodeRef,
        items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return
        if (!ok || !json.ok) {
          clearPromo()
          setPromoError(json.error ?? 'Промокод більше не застосовується до кошика.')
          return
        }
        if (Math.abs((json.discountAmount ?? 0) - (appliedPromo?.discountAmount ?? 0)) > 0.001) {
          setAppliedPromo({
            code: json.code,
            discountAmount: json.discountAmount ?? 0,
            discountType: json.discountType,
            discountValue: json.discountValue,
            description: json.description ?? null,
            isPersonalized: json.isPersonalized,
          })
        }
      })
      .catch(() => {
        /* ignore transient errors */
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, hydrated, promoCodeRef])

  if (!hydrated) {
    return (
      <div className="min-h-[100dvh] bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="h-9 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="h-64 animate-pulse rounded-2xl bg-card" />
            <div className="h-72 animate-pulse rounded-2xl bg-card" />
          </div>
        </div>
      </div>
    )
  }

  if (state.items.length === 0) {
    return (
      <div className="min-h-[65vh] bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-12">
          <div className="mx-auto max-w-xl rounded-2xl border bg-card p-8 text-center shadow-xs sm:p-10">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-light/50 text-brand-dark">
              <ShoppingCart size={26} />
            </div>
            <h1 className="mb-2 text-2xl font-bold text-foreground sm:text-3xl">
              Кошик порожній
            </h1>
            <p className="mb-6 text-sm text-muted-foreground sm:text-base">
              Додайте улюблені корми, іграшки чи аксесуари — і ми швидко доставимо їх по Україні.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                size="lg"
                className="bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
                nativeButton={false}
                render={<Link href="/search" />}
              >
                До каталогу
              </Button>
              <Button
                size="lg"
                variant="outline"
                nativeButton={false}
                render={<Link href="/promotions" />}
              >
                Дивитись акції
              </Button>
            </div>
          </div>

          {recommended.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-4 text-xl font-bold text-foreground">Може зацікавити</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {recommended.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    )
  }

  const totals = calculateCartTotals(state.items, appliedPromo?.discountAmount ?? 0)
  const hasBlockingIssues = state.items.some((i) => {
    const issue = issuesById[i.productId]
    return issue === 'unavailable' || issue === 'out_of_stock' || i.maxQty <= 0
  })

  return (
    <div className="min-h-[70vh] bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-24 lg:pt-8 lg:pb-8">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Кошик
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {totals.totalItems} {pluralizeProducts(totals.totalItems)}
            </p>
          </div>

          {clearConfirm ? (
            <div className="flex items-center gap-1 rounded-xl border bg-card px-2 py-0.5 text-xs">
              <span className="text-muted-foreground">Очистити все?</span>
              <Button
                type="button"
                variant="destructive"
                className="min-h-11 min-w-11"
                onClick={() => {
                  clearCart()
                  setClearConfirm(false)
                }}
              >
                Так
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 min-w-11"
                onClick={() => setClearConfirm(false)}
              >
                Ні
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setClearConfirm(true)}
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-destructive"
            >
              <Trash2 size={15} />
              Очистити кошик
            </button>
          )}
        </div>

        {priceNotice && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-brand/40 bg-brand-light/30 px-4 py-2.5 text-sm text-foreground">
            <span className="flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0 text-brand-dark" />
              {priceNotice}
            </span>
            <button
              type="button"
              onClick={() => setPriceNotice(null)}
              aria-label="Закрити"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px] lg:items-start">
          {/* Items list card */}
          <div className="rounded-2xl border bg-card shadow-xs">
            <div className="divide-y">
              {state.items.map((item) => {
                const issue = issuesById[item.productId]
                const unavailable = issue === 'unavailable' || issue === 'out_of_stock' || item.maxQty <= 0
                const hasDiscount = Boolean(
                  item.compareAtPrice && item.compareAtPrice > item.price
                )
                const discountPct = hasDiscount
                  ? Math.round((1 - item.price / item.compareAtPrice!) * 100)
                  : 0

                return (
                  <div
                    key={item.productId}
                    className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5 ${
                      unavailable ? 'bg-muted/30 opacity-80' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <Link
                        href={`/products/${item.slug}`}
                        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:h-24 sm:w-24"
                      >
                        {item.image ? (
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            sizes="96px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                            Немає фото
                          </div>
                        )}
                        {hasDiscount && !unavailable && (
                          <span className="absolute left-1.5 top-1.5 rounded bg-brand px-1.5 py-0.5 text-xs font-bold text-text-on-brand">
                            -{discountPct}%
                          </span>
                        )}
                      </Link>

                      <div className="min-w-0 flex-1 space-y-1">
                        <Link
                          href={`/products/${item.slug}`}
                          className="line-clamp-2 text-sm font-semibold text-foreground hover:text-brand-dark sm:text-base"
                        >
                          {item.name}
                        </Link>
                        {item.sku && (
                          <p className="text-xs text-muted-foreground">Артикул {item.sku}</p>
                        )}
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {formatPrice(item.price)}
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-muted-foreground line-through">
                              {formatPrice(item.compareAtPrice!)}
                            </span>
                          )}
                        </div>
                        {unavailable ? (
                          <p className="text-xs font-medium text-destructive">
                            {issue === 'unavailable'
                              ? 'Товар більше недоступний — видаліть його.'
                              : 'Немає в наявності — видаліть перед оформленням.'}
                          </p>
                        ) : item.maxQty > 0 && item.maxQty <= 5 ? (
                          <p className="text-xs text-brand-dark">
                            Залишилось лише {item.maxQty} шт.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end sm:gap-3">
                      <div className="inline-flex h-11 items-center rounded-lg border bg-background px-0.5">
                        <button
                          type="button"
                          aria-label="Зменшити кількість"
                          onClick={() => updateQty(item.productId, item.qty - 1)}
                          disabled={unavailable || item.qty <= 1}
                          className="flex h-11 w-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          aria-label="Збільшити кількість"
                          onClick={() => updateQty(item.productId, item.qty + 1)}
                          disabled={unavailable || item.qty >= item.maxQty}
                          className="flex h-11 w-11 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div className="w-24 text-right">
                        <p className="text-sm font-bold text-foreground sm:text-base">
                          {formatPrice(item.price * item.qty)}
                        </p>
                        {hasDiscount && (
                          <p className="text-xs text-muted-foreground line-through">
                            {formatPrice(item.compareAtPrice! * item.qty)}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`Видалити ${item.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Sticky summary card */}
          <aside className="space-y-3 lg:sticky lg:top-6">
            {/* Free shipping progress */}
            <div className="rounded-2xl border bg-card p-4 shadow-xs">
              <div className="mb-2 flex items-center gap-2 text-sm">
                <Truck size={16} className="shrink-0 text-brand-dark" />
                {totals.qualifiesForFreeShipping ? (
                  <span className="font-medium text-foreground">
                    У вас <span className="font-bold">безкоштовна доставка</span> 🎉
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    До безкоштовної доставки лишилось{' '}
                    <span className="font-semibold text-foreground">
                      {formatPrice(totals.remainingForFreeShipping)}
                    </span>
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-300"
                  style={{ width: `${totals.freeShippingProgress}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Безкоштовно від {formatPrice(FREE_SHIPPING_THRESHOLD)}
              </p>
            </div>

            {/* Promo code card */}
            <div className="rounded-2xl border bg-card p-4 shadow-xs">
              <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Tag size={15} className="text-brand-dark" />
                Промокод
              </div>

              {appliedPromo ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-brand/40 bg-brand-light/30 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                      <CheckCircle2 size={14} className="shrink-0 text-brand-dark" />
                      <span className="font-mono">{appliedPromo.code}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Знижка −{formatPrice(appliedPromo.discountAmount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearPromo()
                      setPromoError('')
                    }}
                    aria-label="Прибрати промокод"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void applyPromoCode(promoInput)
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Введіть код"
                    className="h-11 font-mono uppercase"
                  />
                  <Button type="submit" variant="outline" className="min-h-11 min-w-11" disabled={promoBusy}>
                    {promoBusy ? '...' : 'OK'}
                  </Button>
                </form>
              )}

              {promoError && <p className="mt-2 text-xs text-destructive">{promoError}</p>}

              {!appliedPromo && suggestedPromos.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Доступні для вас:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedPromos.map((p) => (
                      <button
                        key={p.code}
                        type="button"
                        disabled={promoBusy}
                        onClick={() => void applyPromoCode(p.code)}
                        className="inline-flex min-h-11 items-center gap-1 rounded-full border border-brand/50 bg-brand-light/30 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-brand-light/60"
                      >
                        <span className="font-mono">{p.code}</span>
                        <span className="text-brand-dark">
                          {p.discount_type === 'percent'
                            ? `−${p.discount_value}%`
                            : `−${formatPrice(p.discount_value)}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Order totals card */}
            <div className="rounded-2xl border bg-card p-5 shadow-xs">
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    Товари ({totals.totalItems} {pluralizeProducts(totals.totalItems)})
                  </span>
                  <span className="text-foreground">{formatPrice(totals.originalSubtotal)}</span>
                </div>

                {totals.saleSavings > 0 && (
                  <div className="flex justify-between text-brand-dark">
                    <span>Знижка за акціями</span>
                    <span className="font-medium">−{formatPrice(totals.saleSavings)}</span>
                  </div>
                )}

                {totals.promoSavings > 0 && (
                  <div className="flex justify-between text-brand-dark">
                    <span>Промокод ({appliedPromo?.code})</span>
                    <span className="font-medium">−{formatPrice(totals.promoSavings)}</span>
                  </div>
                )}

                <div className="flex justify-between text-muted-foreground">
                  <span>Доставка</span>
                  <span className="text-foreground">
                    {totals.qualifiesForFreeShipping ? 'Безкоштовно' : 'За тарифами'}
                  </span>
                </div>
              </div>

              <div className="my-4 border-t pt-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-semibold text-foreground">До сплати</span>
                  <span className="text-xl font-bold text-foreground">
                    {formatPrice(totals.total)}
                  </span>
                </div>
              </div>

              <div ref={checkoutCtaRef}>
                {hasBlockingIssues ? (
                  <div className="space-y-2">
                    <Button size="lg" className="min-h-12 w-full" disabled>
                      Оформити замовлення
                    </Button>
                    <p className="text-center text-xs text-destructive">
                      Видаліть недоступні товари, щоб продовжити.
                    </p>
                  </div>
                ) : (
                  <Button
                    size="lg"
                    className="min-h-12 w-full gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
                    nativeButton={false}
                    render={<Link href="/checkout" />}
                  >
                    Оформити замовлення
                    <ArrowRight size={16} />
                  </Button>
                )}
              </div>

              <Link
                href="/search"
                className="mt-3 flex min-h-11 items-center justify-center text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Продовжити покупки
              </Link>
            </div>
          </aside>
        </div>

        {recommended.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 text-xl font-bold text-foreground">Разом із цим купують</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {recommended.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        )}
      </div>

      {showStickyCheckout && (
        <div
          role="region"
          aria-label="Оформлення замовлення"
          className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 rounded-2xl border bg-card/95 shadow-[0_8px_24px_rgba(47,54,64,0.12)] backdrop-blur md:inset-x-0 md:bottom-0 md:rounded-none md:border-x-0 md:border-b-0 md:pb-[env(safe-area-inset-bottom)] md:shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden"
        >
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 shrink-0">
              <p className="text-xs text-muted-foreground">До сплати</p>
              <p className="text-lg font-bold leading-tight text-foreground">
                {formatPrice(totals.total)}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              {hasBlockingIssues ? (
                <>
                  <Button size="lg" className="min-h-12 w-full" disabled>
                    Оформити замовлення
                  </Button>
                  <p className="mt-1 text-center text-xs text-destructive">
                    Видаліть недоступні товари
                  </p>
                </>
              ) : (
                <Button
                  size="lg"
                  className="min-h-12 w-full gap-2 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
                  nativeButton={false}
                  render={<Link href="/checkout" />}
                >
                  Оформити замовлення
                  <ArrowRight size={16} />
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
