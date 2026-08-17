'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useCart } from '@/context/cart'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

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

  useEffect(() => {
    if (state.items.length === 0) {
      router.replace('/cart')
    }
  }, [state.items.length, router])

  if (state.items.length === 0) {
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
      <h1 className="mb-8 text-3xl font-bold">Оформлення замовлення</h1>

      <div className="grid gap-8 md:grid-cols-2">
        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map(({ key, label, type }) => (
            <div key={key} className="space-y-2">
              <Label htmlFor={key}>{label}</Label>
              <Input
                id={key}
                type={type}
                value={(form as any)[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                required
              />
            </div>
          ))}

          <div className="space-y-2">
            <Label htmlFor="notes">Примітки до замовлення</Label>
            <Textarea
              id="notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={3}
            />
          </div>

          {error && (
            <p className="text-base text-red-500">{error}</p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Обробка...' : `Замовити (${formatPrice(totalPrice)})`}
          </Button>
        </form>

        <div>
          <h2 className="mb-4 text-lg font-semibold">Ваше замовлення</h2>
          <div className="space-y-3 rounded-lg border p-4">
            {state.items.map((item) => (
              <div key={item.productId} className="flex justify-between text-base">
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
