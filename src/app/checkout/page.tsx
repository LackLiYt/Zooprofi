'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Lock, Trash2, Truck } from 'lucide-react'
import { useCart } from '@/context/cart'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

const DRAFT_KEY = 'zooprofi-checkout-draft'

type FormKey = 'fullName' | 'phone' | 'email' | 'city' | 'address' | 'postCode' | 'notes'

interface FormState {
  fullName: string
  phone: string
  email: string
  city: string
  address: string
  postCode: string
  notes: string
}

const EMPTY_FORM: FormState = {
  fullName: '',
  phone: '',
  email: '',
  city: '',
  address: '',
  postCode: '',
  notes: '',
}

type FieldDef = {
  key: FormKey
  label: string
  type: string
  autocomplete: string
  inputMode?: 'text' | 'tel' | 'email'
  placeholder?: string
  optional?: boolean
  autoCompleteHint?: string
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
  {
    key: 'city',
    label: 'Місто',
    type: 'text',
    autocomplete: 'address-level2',
    placeholder: 'Київ',
  },
  {
    key: 'address',
    label: 'Адреса доставки',
    type: 'text',
    autocomplete: 'street-address',
    placeholder: 'вул. Прикладна, 1, кв. 2',
  },
  {
    key: 'postCode',
    label: 'Поштовий індекс',
    type: 'text',
    autocomplete: 'postal-code',
    placeholder: '01001',
    optional: true,
  },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 10 && !digits.startsWith('0')) {
    return `+38${digits}`
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+38${digits.slice(1)}`
  }
  if (digits.length === 12 && digits.startsWith('38')) {
    return `+${digits}`
  }
  return value
}

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').replace(/^38(?=\d)/, '')
  const phone = digits.length === 10 ? `+38 ${digits}` : digits.length > 10 ? `+${digits}` : value
  if (phone.length < 4) return phone
  const d = phone.replace(/\D/g, '')
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)]
  return `+${parts.filter(Boolean).join(' ')}`
}

function validate(key: FormKey, value: string): string {
  const v = value.trim()
  switch (key) {
    case 'fullName':
      return v.length >= 3 ? '' : 'Вкажіть ім\'я та прізвище'
    case 'phone': {
      const digits = v.replace(/\D/g, '')
      return digits.length >= 10 ? '' : 'Вкажіть коректний номер телефону'
    }
    case 'email':
      return EMAIL_RE.test(v) ? '' : 'Вкажіть коректний email'
    case 'city':
      return v.length >= 2 ? '' : 'Вкажіть місто'
    case 'address':
      return v.length >= 5 ? '' : 'Вкажіть адресу доставки'
    default:
      return ''
  }
}

export default function CheckoutPage() {
  const { state, clearCart, removeItem } = useCart()
  const router = useRouter()
  const supabase = createClient()

  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Partial<Record<FormKey, string>>>({})
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const ready = useRef(false)

  useEffect(() => {
    if (state.items.length === 0) {
      router.replace('/cart')
    }
  }, [state.items.length, router])

  useEffect(() => {
    let cancelled = false

    async function hydrate() {
      let draft: Partial<FormState> = {}
      const raw = localStorage.getItem(DRAFT_KEY)
      if (raw) {
        try {
          draft = JSON.parse(raw)
        } catch {
          /* ignore */
        }
      }

      const { data: { user } } = await supabase.auth.getUser()
      if (cancelled) return

      if (!user) {
        setUserEmail(null)
        setForm((prev) => ({ ...prev, ...draft }))
        ready.current = true
        return
      }
      setUserEmail(user.email ?? null)

      const [{ data: profile }, { data: lastOrder }] = await Promise.all([
        supabase.from('profiles').select('full_name, phone').eq('id', user.id).single(),
        supabase
          .from('orders')
          .select('shipping_address')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      if (cancelled) return

      const addr = lastOrder?.shipping_address as
        | { city?: string; address?: string; postCode?: string; post_code?: string }
        | null
        | undefined
      const metaName = user.user_metadata?.full_name as string | undefined

      setForm((prev) => ({
        ...prev,
        ...draft,
        fullName: prev.fullName || draft.fullName || profile?.full_name || metaName || '',
        phone: prev.phone || draft.phone || profile?.phone || '',
        email: prev.email || draft.email || user.email || '',
        city: prev.city || draft.city || addr?.city || '',
        address: prev.address || draft.address || addr?.address || '',
        postCode: prev.postCode || draft.postCode || addr?.postCode || addr?.post_code || '',
      }))
      ready.current = true
    }

    hydrate()
    return () => {
      cancelled = true
    }
  }, [supabase])

  useEffect(() => {
    if (!ready.current) return
    const t = setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form))
    }, 300)
    return () => clearTimeout(t)
  }, [form])

  if (state.items.length === 0) {
    return null
  }

  function updateField(key: FormKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: validate(key, value) }))
    }
  }

  function handleBlur(key: FormKey) {
    const value = key === 'phone' ? formatPhone(form.phone) : form[key]
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: validate(key, value) }))
  }

  function validateAll(): boolean {
    const next: Partial<Record<FormKey, string>> = {}
    for (const field of FIELDS) {
      const msg = validate(field.key, form[field.key])
      if (msg) next[field.key] = msg
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function getQty(productId: number): number {
    return quantities[productId] ?? state.items.find((i) => i.productId === productId)?.qty ?? 0
  }

  function setQty(productId: number, qty: number) {
    setQuantities((prev) => ({ ...prev, [productId]: qty }))
  }

  const effectiveTotal = state.items.reduce(
    (s, i) => s + i.price * getQty(i.productId),
    0
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validateAll()) return

    setLoading(true)
    setError('')

    const items = state.items
      .map((i) => ({ productId: i.productId, qty: getQty(i.productId) }))
      .filter((i) => i.qty > 0)

    if (items.length === 0) {
      setError('Додайте хоча б один товар у замовлення')
      setLoading(false)
      return
    }

    const shippingAddress = {
      full_name: form.fullName.trim(),
      phone: normalizePhone(form.phone.trim()),
      email: form.email.trim(),
      city: form.city.trim(),
      address: form.address.trim(),
      post_code: form.postCode.trim(),
    }

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items,
        shipping_address: shippingAddress,
        payment_provider: 'wayforpay',
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      setError(data.error ?? 'Помилка створення замовлення')
      setLoading(false)
      return
    }

    localStorage.removeItem(DRAFT_KEY)
    clearCart()
    router.push(`/orders/${data.orderId}`)
  }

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
          {FIELDS.map(({ key, label, type, autocomplete, inputMode, placeholder, optional }) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={key}>
                {label}
                {optional && <span className="ml-1 text-sm text-muted-foreground">(необов&apos;язково)</span>}
              </Label>
              <Input
                id={key}
                type={type}
                autoComplete={autocomplete}
                inputMode={inputMode}
                placeholder={placeholder}
                value={form[key]}
                onChange={(e) => updateField(key, e.target.value)}
                onBlur={() => handleBlur(key)}
                aria-invalid={Boolean(errors[key])}
                required={!optional}
              />
              {errors[key] ? (
                <p className="text-sm text-red-500">{errors[key]}</p>
              ) : (
                <p className="text-xs text-muted-foreground" aria-hidden="true">
                  {key === 'phone' ? 'Наприклад: +38 050 123 45 67' : key === 'postCode' ? 'Для зручності кур\'єра' : ''}
                </p>
              )}
            </div>
          ))}

          <div className="space-y-2">
            <Label htmlFor="notes">
              Примітки до замовлення
              <span className="ml-1 text-sm text-muted-foreground">(необов&apos;язково)</span>
            </Label>
            <Textarea
              id="notes"
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              rows={3}
            />
          </div>

          {error && (
            <p className="text-base text-red-500">{error}</p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? 'Обробка...' : `Підтвердити замовлення (${formatPrice(effectiveTotal)})`}
          </Button>

          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Lock className="size-3.5" />
            <span>Оплата через WayForPay — дані захищені</span>
          </div>
        </form>

        <div>
          <h2 className="mb-4 text-lg font-semibold">Ваше замовлення</h2>
          <div className="space-y-3 rounded-lg border p-4">
            {state.items.map((item) => {
              const qty = getQty(item.productId)
              const zeroed = qty === 0
              return (
                <div
                  key={item.productId}
                  className={cn(
                    'flex items-center justify-between gap-3 text-base transition-opacity',
                    zeroed && 'opacity-50'
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`Видалити ${item.name}`}
                        className="shrink-0 text-muted-foreground transition-colors hover:text-red-500"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    {zeroed && (
                      <p className="text-xs text-muted-foreground">Не увійде в замовлення</p>
                    )}
                    <div className="mt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQty(item.productId, Math.max(0, qty - 1))}
                        disabled={qty <= 0}
                        aria-label="Зменшити кількість"
                        className="flex h-6 w-6 items-center justify-center rounded-md border text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="min-w-6 text-center text-sm">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty(item.productId, Math.min(item.maxQty, qty + 1))}
                        disabled={qty >= item.maxQty}
                        aria-label="Збільшити кількість"
                        className="flex h-6 w-6 items-center justify-center rounded-md border text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <span className="shrink-0">{formatPrice(item.price * qty)}</span>
                </div>
              )
            })}
            <div className="border-t pt-3">
              <div className="flex items-center justify-between text-base text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Truck className="size-4" />
                  Доставка
                </span>
                <span>Нова Пошта / самовивіз</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-lg font-semibold">
                <span>До сплати:</span>
                <span>{formatPrice(effectiveTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
