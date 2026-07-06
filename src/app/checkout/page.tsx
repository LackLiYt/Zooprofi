'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useCart } from '@/context/cart'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'

export default function CheckoutPage() {
  const { state, totalPrice, clearCart } = useCart()
  const router = useRouter()
  const supabase = createClient()

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    city: '',
    address: '',
    postCode: '',
    notes: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (state.items.length === 0) {
    router.push('/cart')
    return null
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()

    const shippingAddress = {
      full_name: form.fullName,
      phone: form.phone,
      email: form.email,
      city: form.city,
      address: form.address,
      post_code: form.postCode,
    }

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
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

    clearCart()
    router.push(`/orders/${data.orderId}`)
  }

  const fields = [
    { key: 'fullName', label: 'ПІБ', type: 'text' },
    { key: 'phone', label: 'Телефон', type: 'tel' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'city', label: 'Місто', type: 'text' },
    { key: 'address', label: 'Адреса доставки', type: 'text' },
    { key: 'postCode', label: 'Поштовий індекс', type: 'text' },
  ]

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-8 text-2xl font-bold">Оформлення замовлення</h1>

      <div className="grid gap-8 md:grid-cols-2">
        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map(({ key, label, type }) => (
            <div key={key}>
              <label htmlFor={key} className="block text-sm font-medium">
                {label}
              </label>
              <input
                id={key}
                type={type}
                value={(form as any)[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                required
                className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
              />
            </div>
          ))}

          <div>
            <label htmlFor="notes" className="block text-sm font-medium">
              Примітки до замовлення
            </label>
            <textarea
              id="notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
              rows={3}
            />
          </div>

          {error && (
            <p className="text-sm text-red-500">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-primary py-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {loading ? 'Обробка...' : `Замовити (${formatPrice(totalPrice)})`}
          </button>
        </form>

        <div>
          <h2 className="mb-4 font-semibold">Ваше замовлення</h2>
          <div className="space-y-3 rounded-lg border p-4">
            {state.items.map((item) => (
              <div key={item.productId} className="flex justify-between text-sm">
                <span>
                  {item.name} x{item.qty}
                </span>
                <span>{formatPrice(item.price * item.qty)}</span>
              </div>
            ))}
            <div className="border-t pt-3 font-semibold">
              <div className="flex justify-between">
                <span>До сплати:</span>
                <span>{formatPrice(totalPrice)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
