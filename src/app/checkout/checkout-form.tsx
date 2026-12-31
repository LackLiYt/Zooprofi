'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Banknote, ChevronDown, CreditCard, Lock, Trash2, Truck, Store } from 'lucide-react'
import { useCart, type CartItem } from '@/context/cart'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/format'
import {
  calculateCartTotals,
  FREE_SHIPPING_THRESHOLD,
  pluralizeProducts,
} from '@/lib/cart/utils'
import { isSyntheticEmail, normalizePhoneE164 } from '@/lib/telegram/phone'
import { formatPhoneInput } from '@/lib/phone-input'
import { Combobox } from '@/components/combobox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { NP_CITIES, NP_BRANCHES } from '@/lib/nova-poshta'
import type { StoreLocation } from '@/lib/queries/locations'

const DRAFT_KEY = 'zooprofi-checkout-draft'

type DeliveryMethod = 'nova_poshta' | 'pickup'
type PaymentMethod = 'cod' | 'online_wayforpay'

type FormKey = 'fullName' | 'phone' | 'email' | 'city' | 'npBranch' | 'notes'

interface FormState {
  fullName: string
  phone: string
  email: string
  city: string
  npBranch: string
  notes: string
}

const EMPTY_FORM: FormState = {
  fullName: '',
  phone: '',
  email: '',
  city: '',
  npBranch: '',
  notes: '',
}

type FieldDef = {
  key: FormKey
  label: string
  type: string
  autocomplete: string
  inputMode?: 'text' | 'tel' | 'email'
  placeholder?: string
}

const FIELDS: FieldDef[] = [
  {
    key: 'fullName',
    label: 'ПІБ',
    type: 'text',
    autocomplete: 'name',
    placeholder: 'Іван Петренко',
  },
  {
    key: 'phone',
    label: 'Телефон',
    type: 'tel',
    autocomplete: 'tel',
    inputMode: 'tel',
    placeholder: '+38 050 123 45 67',
  },
  {
    key: 'email',
    label: 'Email',
    type: 'email',
    autocomplete: 'email',
    inputMode: 'email',
    placeholder: 'you@email.com',
  },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function formatPhone(value: string): string {
  const e164 = normalizePhoneE164(value)
  if (e164 && e164.startsWith('+380') && e164.length === 13) {
    const d = e164.slice(1)
    return `+${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`
  }
  return value
}

function validate(
  key: FormKey,
  value: string,
  deliveryMethod: DeliveryMethod,
  emailOptional = false
): string {
  const v = value.trim()
  switch (key) {
    case 'fullName':
      return v.length >= 3 ? '' : 'Вкажіть ім\'я та прізвище'
    case 'phone': {
      return normalizePhoneE164(v) ? '' : 'Вкажіть коректний номер телефону (наприклад, +380501234567)'
    }
    case 'email':
      if (!v && emailOptional) return ''
      return EMAIL_RE.test(v) ? '' : 'Вкажіть коректний email'
    case 'city':
      return deliveryMethod === 'nova_poshta' && v.length < 2 ? 'Вкажіть місто' : ''
    case 'npBranch':
      return deliveryMethod === 'nova_poshta' && v.length < 1 ? 'Вкажіть № відділення' : ''
    default:
      return ''
  }
}

export interface CheckoutInitialData {
  fullName: string
  phone: string
  email: string
  userEmail: string | null
  lastCity: string
  lastNpBranch: string
  lastDeliveryMethod?: DeliveryMethod
}

export function CheckoutForm({
  locations,
  onlinePaymentEnabled = false,
  initialData,
}: {
  locations: StoreLocation[]
  onlinePaymentEnabled?: boolean
  initialData?: CheckoutInitialData
}) {
  const {
    state,
    hydrated,
    clearCart,
    removeItem,
    updateQty,
    syncItems,
    appliedPromo,
    setAppliedPromo,
    clearPromo,
  } = useCart()
  const router = useRouter()

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Partial<Record<FormKey, string>>>({})
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('nova_poshta')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    onlinePaymentEnabled ? 'online_wayforpay' : 'cod'
  )
  const [storeId, setStoreId] = useState('')
  const [storeError, setStoreError] = useState('')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [promoNotice, setPromoNotice] = useState('')
  const ready = useRef(false)
  const validationKeyRef = useRef('')
  const orderCompletedRef = useRef(false)

  useEffect(() => {
    if (hydrated && state.items.length === 0 && !orderCompletedRef.current) {
      router.replace('/cart')
    }
  }, [hydrated, state.items.length, router])

  // Live stock/price validation on checkout entry & qty changes
  const itemsKey = state.items.map((i) => `${i.productId}:${i.qty}`).join(',')
  useEffect(() => {
    if (!hydrated || state.items.length === 0) return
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
      .then(
        (
          json: {
            items?: Array<{
              productId: number
              available: boolean
              price?: number
              compareAtPrice?: number | null
              stockQty: number
              sku?: string
              slug?: string
              name?: string
              image?: string | null
            }>
          } | null
        ) => {
          if (cancelled || !json?.items) return
          const map = new Map(json.items.map((e) => [e.productId, e]))
          let needsSync = false
          const updated: CartItem[] = state.items.map((item) => {
            const entry = map.get(item.productId)
            if (!entry) return item
            if (!entry.available) {
              if (item.maxQty !== 0) needsSync = true
              return { ...item, maxQty: 0 }
            }
            const nextPrice = entry.price ?? item.price
            const nextMax = entry.stockQty
            const nextQty = Math.min(item.qty, Math.max(1, nextMax))
            if (
              Math.abs(nextPrice - item.price) > 0.001 ||
              nextMax !== item.maxQty ||
              nextQty !== item.qty
            ) {
              needsSync = true
            }
            return {
              ...item,
              sku: entry.sku ?? item.sku,
              slug: entry.slug ?? item.slug,
              name: entry.name ?? item.name,
              price: nextPrice,
              compareAtPrice:
                entry.compareAtPrice !== undefined ? entry.compareAtPrice : item.compareAtPrice,
              image: entry.image ?? item.image,
              maxQty: nextMax,
              qty: nextQty,
            }
          })
          if (needsSync) {
            validationKeyRef.current = updated.map((i) => `${i.productId}:${i.qty}`).join(',')
            syncItems(updated)
          }
        }
      )
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [hydrated, itemsKey, state.items, syncItems])

  // Live promo re-validation whenever items/qty change (fixes BuyNow / ApplyPromo 0 discount)
  const promoCode = appliedPromo?.code ?? null
  useEffect(() => {
    if (!hydrated || !promoCode || state.items.length === 0) return
    let cancelled = false
    fetch('/api/promos/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: promoCode,
        items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return
        if (!ok || !json.ok) {
          clearPromo()
          setPromoNotice(json.error ?? 'Промокод більше не застосовується до замовлення.')
          return
        }
        setPromoNotice('')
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
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, hydrated, promoCode])

  useEffect(() => {
    async function hydrate() {
      let draft: Partial<FormState> & {
        deliveryMethod?: DeliveryMethod
        paymentMethod?: PaymentMethod
        storeId?: string
      } = {}
      try {
        const raw = localStorage.getItem(DRAFT_KEY)
        if (raw) draft = JSON.parse(raw)
      } catch {
        /* ignore */
      }

      const validDraftStore =
        draft.storeId && locations.some((l) => l.id === draft.storeId) ? draft.storeId : ''

      if (!initialData) {
        setUserEmail(null)
        setForm((prev) => ({ ...prev, ...draft }))
        if (draft.deliveryMethod) setDeliveryMethod(draft.deliveryMethod)
        if (draft.paymentMethod === 'online_wayforpay' && onlinePaymentEnabled) {
          setPaymentMethod('online_wayforpay')
        } else if (draft.paymentMethod === 'cod') {
          setPaymentMethod('cod')
        }
        setStoreId(validDraftStore)
        ready.current = true
        return
      }
      setUserEmail(initialData.userEmail)

      const cleanDraftEmail = draft.email && !isSyntheticEmail(draft.email) ? draft.email : ''

      setForm((prev) => ({
        ...prev,
        ...draft,
        fullName: prev.fullName || draft.fullName || initialData.fullName || '',
        phone: prev.phone || draft.phone || initialData.phone || '',
        email: prev.email || cleanDraftEmail || initialData.email,
        city: prev.city || draft.city || initialData.lastCity || '',
        npBranch: prev.npBranch || draft.npBranch || initialData.lastNpBranch || '',
      }))
      setDeliveryMethod(draft.deliveryMethod ?? initialData.lastDeliveryMethod ?? 'nova_poshta')
      if (draft.paymentMethod === 'online_wayforpay' && onlinePaymentEnabled) {
        setPaymentMethod('online_wayforpay')
      } else if (draft.paymentMethod === 'cod') {
        setPaymentMethod('cod')
      }
      setStoreId(validDraftStore)
      ready.current = true
    }

    hydrate()
  }, [initialData, locations, onlinePaymentEnabled])

  useEffect(() => {
    if (!ready.current) return
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ ...form, deliveryMethod, paymentMethod, storeId })
        )
      } catch {
        /* ignore */
      }
    }, 300)
    return () => clearTimeout(t)
  }, [form, deliveryMethod, paymentMethod, storeId])

  if (!hydrated || state.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8" aria-hidden="true">
        <div className="h-[540px] animate-pulse rounded-xl bg-muted" />
        <div className="mt-6 h-[340px] animate-pulse rounded-xl bg-muted" />
      </div>
    )
  }

  function updateField(key: FormKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors((prev) => ({
        ...prev,
        [key]: validate(key, value, deliveryMethod, true),
      }))
    }
  }

  function handleCityChange(value: string) {
    setForm((prev) => {
      const branches = NP_BRANCHES[value] ?? []
      const keepBranch =
        prev.city === value || (branches.length > 0 && branches.includes(prev.npBranch))
      return {
        ...prev,
        city: value,
        npBranch: keepBranch ? prev.npBranch : '',
      }
    })
    if (errors.city) {
      setErrors((prev) => ({
        ...prev,
        city: validate('city', value, deliveryMethod, true),
      }))
    }
  }

  function handleBlur(key: FormKey) {
    const value = key === 'phone' ? formatPhone(form.phone) : form[key]
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({
      ...prev,
      [key]: validate(key, value, deliveryMethod, true),
    }))
  }

  function validateAll(): boolean {
    const next: Partial<Record<FormKey, string>> = {}
    for (const field of FIELDS) {
      const msg = validate(field.key, form[field.key], deliveryMethod, true)
      if (msg) next[field.key] = msg
    }
    if (deliveryMethod === 'nova_poshta') {
      for (const key of ['city', 'npBranch'] as const) {
        const msg = validate(key, form[key], deliveryMethod, true)
        if (msg) next[key] = msg
      }
    }
    setErrors(next)

    let ok = Object.keys(next).length === 0
    if (deliveryMethod === 'pickup') {
      if (!storeId) {
        setStoreError('Оберіть магазин для самовивозу')
        ok = false
      } else {
        setStoreError('')
      }
    }
    return ok
  }

  function setQty(productId: number, qty: number) {
    if (qty <= 0) {
      removeItem(productId)
      return
    }
    updateQty(productId, qty)
  }

  const totals = calculateCartTotals(state.items, appliedPromo?.discountAmount ?? 0)
  const hasUnavailable = state.items.some((i) => i.maxQty <= 0)

  const selectedStore = locations.find((l) => l.id === storeId)
  const storeOption = (l: StoreLocation) => `${l.name} — ${l.city}, ${l.addressShort}`
  const selectedStoreOption = selectedStore ? storeOption(selectedStore) : ''

  function handleStoreChange(value: string) {
    const loc = locations.find((l) => storeOption(l) === value)
    setStoreId(loc?.id ?? '')
    setStoreError('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validateAll()) return
    if (hasUnavailable) {
      setError('Видаліть недоступні товари перед оформленням замовлення.')
      return
    }

    setLoading(true)
    setError('')

    const items = state.items
      .filter((i) => i.qty > 0 && i.maxQty > 0)
      .map((i) => ({ productId: i.productId, qty: i.qty }))

    if (items.length === 0) {
      setError('Додайте хоча б один товар у замовлення')
      setLoading(false)
      return
    }

    const cleanPhone = normalizePhoneE164(form.phone.trim()) ?? form.phone.trim()
    const shippingAddress =
      deliveryMethod === 'pickup'
        ? {
            full_name: form.fullName.trim(),
            phone: cleanPhone,
            email: form.email.trim(),
            delivery_method: 'pickup',
            store: selectedStore?.address ?? selectedStore?.addressShort ?? '',
          }
        : {
            full_name: form.fullName.trim(),
            phone: cleanPhone,
            email: form.email.trim(),
            delivery_method: 'nova_poshta',
            city: form.city.trim(),
            np_branch: form.npBranch.trim(),
          }

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          shipping_address: shippingAddress,
          payment_method: paymentMethod,
          payment_provider: paymentMethod === 'online_wayforpay' ? 'wayforpay' : null,
          notes: form.notes.trim(),
          promo_code: appliedPromo?.code ?? null,
        }),
      })

      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string
        paymentUrl?: string
        error?: string
      }

      if (!res.ok || !data.orderId) {
        setError(data.error ?? 'Помилка створення замовлення')
        return
      }

      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {
        /* ignore */
      }
      clearPromo()
      orderCompletedRef.current = true
      clearCart()

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl
        return
      }
      router.push(`/orders/${data.orderId}`)
    } catch {
      setError('Помилка з’єднання. Перевірте інтернет і спробуйте ще раз.')
    } finally {
      setLoading(false)
    }
  }

  function renderOrderItem(item: CartItem) {
    const unavailable = item.maxQty <= 0
    return (
      <div
        key={item.productId}
        className={cn(
          'flex items-center justify-between gap-3 text-base transition-opacity',
          unavailable && 'opacity-50'
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 break-words">{item.name}</span>
            <button
              type="button"
              onClick={() => removeItem(item.productId)}
              aria-label={`Видалити ${item.name}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-red-500"
            >
              <Trash2 size={14} />
            </button>
          </div>
          {unavailable && (
            <p className="text-xs text-destructive">Немає в наявності — видаліть позицію</p>
          )}
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setQty(item.productId, item.qty - 1)}
              disabled={unavailable || item.qty <= 1}
              aria-label="Зменшити кількість"
              className="flex h-11 w-11 items-center justify-center rounded-md border text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
            >
              −
            </button>
            <span className="min-w-8 text-center text-sm">{item.qty}</span>
            <button
              type="button"
              onClick={() => setQty(item.productId, Math.min(item.maxQty, item.qty + 1))}
              disabled={unavailable || item.qty >= item.maxQty}
              aria-label="Збільшити кількість"
              className="flex h-11 w-11 items-center justify-center rounded-md border text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>
        <span className="shrink-0">{formatPrice(item.price * item.qty)}</span>
      </div>
    )
  }

  const orderTotals = (
    <div className="space-y-1.5 border-t pt-3">
      {appliedPromo && totals.promoSavings > 0 && (
        <>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Сума товарів</span>
            <span>{formatPrice(totals.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-brand-dark">
            <span>Промокод ({appliedPromo.code})</span>
            <span className="font-medium">−{formatPrice(totals.promoSavings)}</span>
          </div>
        </>
      )}
      <div className="flex items-center justify-between text-base text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Truck className="size-4" />
          Доставка
        </span>
        <span>
          {deliveryMethod === 'pickup'
            ? 'Безкоштовно (самовивіз)'
            : totals.qualifiesForFreeShipping
              ? 'Безкоштовно (Нова Пошта)'
              : `Нова Пошта (від ${formatPrice(FREE_SHIPPING_THRESHOLD)} безкоштовно)`}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between text-lg font-semibold">
        <span>До сплати:</span>
        <span>{formatPrice(totals.total)}</span>
      </div>
    </div>
  )

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-2 text-3xl font-bold">Оформлення замовлення</h1>
      <p className="mb-8 text-base text-muted-foreground">
        {userEmail
          ? 'Дані з вашого профілю підставлені автоматично — лише перевірте їх.'
          : 'Акаунт не обов\'язковий — вкажіть дані та підтвердіть замовлення.'}
      </p>

      {userEmail && (
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Ви ввійшли як:</span>
          <span className="font-medium">{userEmail}</span>
          <Link href="/account" className="ml-auto text-brand hover:text-brand-dark transition-colors">
            Змінити дані профілю
          </Link>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {FIELDS.map(({ key, label, type, autocomplete, inputMode, placeholder }) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={key}>
                {label}
                {key === 'email' && (
                  <span className="ml-1 text-sm font-normal text-muted-foreground">
                    (необовʼязково)
                  </span>
                )}
              </Label>
              <Input
                id={key}
                name={key}
                type={type}
                autoComplete={autocomplete}
                inputMode={inputMode}
                placeholder={placeholder}
                value={form[key]}
                onChange={(e) => {
                  const raw = e.target.value
                  const next =
                    key === 'phone' && raw.length >= form.phone.length
                      ? formatPhoneInput(raw)
                      : raw
                  updateField(key, next)
                }}
                onBlur={() => handleBlur(key)}
                aria-invalid={Boolean(errors[key])}
                required={key !== 'email'}
                className="h-11"
              />
              {errors[key] ? (
                <p className="text-sm text-red-500">{errors[key]}</p>
              ) : (
                <p className="text-xs text-muted-foreground" aria-hidden="true">
                  {key === 'phone' ? 'Наприклад: +38 050 123 45 67' : ''}
                </p>
              )}
            </div>
          ))}

          <div className="space-y-2">
            <Label>Спосіб доставки</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDeliveryMethod('nova_poshta')}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors',
                  deliveryMethod === 'nova_poshta'
                    ? 'border-brand bg-brand/5 text-brand'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                <Image
                  src="/nova-poshta.jpg"
                  alt=""
                  width={18}
                  height={18}
                  className="size-[18px] shrink-0 rounded-[4px] object-cover"
                />
                Нова Пошта
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMethod('pickup')}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors',
                  deliveryMethod === 'pickup'
                    ? 'border-brand bg-brand/5 text-brand'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                <Store className="size-4 shrink-0" />
                Самовивіз з магазину
              </button>
            </div>
          </div>

          {deliveryMethod === 'nova_poshta' ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="city">Місто</Label>
                <Combobox
                  id="city"
                  value={form.city}
                  onChange={handleCityChange}
                  options={NP_CITIES}
                  placeholder="Оберіть або введіть місто"
                  autoComplete="address-level2"
                />
                {errors.city ? (
                  <p className="text-sm text-red-500">{errors.city}</p>
                ) : (
                  <p className="text-xs text-muted-foreground" aria-hidden="true">
                    Доставка на відділення Нової Пошти
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="npBranch">№ відділення Нової Пошти</Label>
                <Combobox
                  id="npBranch"
                  value={form.npBranch}
                  onChange={(v) => updateField('npBranch', v)}
                  options={NP_BRANCHES[form.city] ?? []}
                  placeholder="Оберіть або введіть № відділення чи вулицю"
                  autoComplete="off"
                />
                {errors.npBranch && <p className="text-sm text-red-500">{errors.npBranch}</p>}
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="storeId">Магазин для самовивозу</Label>
              <Combobox
                id="storeId"
                value={selectedStoreOption}
                onChange={handleStoreChange}
                options={locations.map(storeOption)}
                placeholder={
                  locations.length === 0 ? 'Магазинів немає' : 'Оберіть або введіть магазин'
                }
                autoComplete="off"
              />
              {storeError && <p className="text-sm text-red-500">{storeError}</p>}
            </div>
          )}

          <div className="space-y-2">
            <Label>Спосіб оплати</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Спосіб оплати">
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'cod'}
                onClick={() => setPaymentMethod('cod')}
                className={cn(
                  'flex min-h-11 items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors',
                  paymentMethod === 'cod'
                    ? 'border-brand bg-brand/5 text-foreground'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                <Banknote
                  className={cn('mt-0.5 size-4 shrink-0', paymentMethod === 'cod' && 'text-brand')}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">При отриманні</span>
                  <span className="block text-xs text-muted-foreground">
                    Готівкою або карткою у відділенні / магазині
                  </span>
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'online_wayforpay'}
                disabled={!onlinePaymentEnabled}
                onClick={() => setPaymentMethod('online_wayforpay')}
                className={cn(
                  'flex min-h-11 items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                  paymentMethod === 'online_wayforpay'
                    ? 'border-brand bg-brand/5 text-foreground'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                <CreditCard
                  className={cn(
                    'mt-0.5 size-4 shrink-0',
                    paymentMethod === 'online_wayforpay' && 'text-brand'
                  )}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">Карткою онлайн</span>
                  <span className="block text-xs text-muted-foreground">
                    {onlinePaymentEnabled
                      ? 'Visa, Mastercard, Apple / Google Pay'
                      : 'Тимчасово недоступно'}
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">
              Примітки до замовлення
              <span className="ml-1 text-sm text-muted-foreground">(необов&apos;язково)</span>
            </Label>
            <Textarea
              id="notes"
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              maxLength={1000}
              rows={3}
            />
          </div>

          {promoNotice && <p className="text-sm text-amber-700">{promoNotice}</p>}
          {error && <p className="text-base text-red-500">{error}</p>}

          {/* Mobile order summary placed right above submit on < lg; right column is used on lg+ */}
          <details className="group rounded-xl border bg-card lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">Ваше замовлення</span>
                <span className="block text-xs text-muted-foreground">
                  {totals.totalItems} {pluralizeProducts(totals.totalItems)} · показати склад
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="text-xs text-muted-foreground">До сплати</span>
                <span className="text-base font-bold text-foreground">{formatPrice(totals.total)}</span>
                <ChevronDown
                  className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="space-y-4 border-t px-4 py-3">
              <div className="space-y-3">{state.items.map(renderOrderItem)}</div>
              {orderTotals}
            </div>
          </details>

          <Button type="submit" size="lg" className="min-h-11 w-full" disabled={loading || hasUnavailable}>
            {loading
              ? 'Обробка...'
              : `Підтвердити замовлення (${formatPrice(totals.total)})`}
          </Button>

          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Lock className="size-3.5" />
            <span>
              {paymentMethod === 'online_wayforpay' && onlinePaymentEnabled
                ? 'Онлайн-оплата через WayForPay — дані захищені'
                : 'Оплата при отриманні — без передоплати'}
            </span>
          </div>
        </form>

        <div className="hidden lg:block">
          <h2 className="mb-4 text-lg font-semibold">Ваше замовлення</h2>
          <div className="space-y-3 rounded-lg border p-4">
            {state.items.map(renderOrderItem)}
            {orderTotals}
          </div>
        </div>
      </div>
    </div>
  )
}
