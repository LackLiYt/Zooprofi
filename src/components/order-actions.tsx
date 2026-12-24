'use client'

import { useEffect, useState } from 'react'
import { Pencil, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

type OrderActionsProps = {
  orderId: string
  shippingAddress: Record<string, string> | null
  notes: string | null
}

const errorLabels: Record<string, string> = {
  order_not_found: 'Замовлення не знайдено',
  not_allowed: 'Це не ваше замовлення',
  cannot_cancel: 'Замовлення вже не можна скасувати',
  cannot_edit: 'Замовлення вже не можна редагувати',
}

export function OrderActions({ orderId, shippingAddress, notes }: OrderActionsProps) {
  const router = useRouter()
  const [editOpen, setEditOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const deliveryMethod = shippingAddress?.delivery_method ?? 'legacy'

  const [form, setForm] = useState({
    full_name: shippingAddress?.full_name ?? '',
    phone: shippingAddress?.phone ?? '',
    email: shippingAddress?.email ?? '',
    city: shippingAddress?.city ?? '',
    np_branch: shippingAddress?.np_branch ?? '',
    store: shippingAddress?.store ?? '',
    address: shippingAddress?.address ?? '',
    post_code: shippingAddress?.post_code ?? '',
    notes: notes ?? '',
  })

  useEffect(() => {
    if (!editOpen && !cancelOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setEditOpen(false)
        setCancelOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [editOpen, cancelOpen])

  function setField(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleCancel() {
    setBusy(true)
    setError('')
    const res = await fetch(`/api/orders/${orderId}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => ({}))) as { error?: string }
    if (!res?.ok) {
      setError(errorLabels[json.error ?? ''] ?? json.error ?? 'Помилка скасування')
      setBusy(false)
      return
    }
    setBusy(false)
    setCancelOpen(false)
    void fetch(`/api/orders/${orderId}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'cancelled' }),
    }).catch(() => {})
    router.refresh()
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const cleanName = form.full_name.trim()
    const rawPhone = form.phone.trim()
    const normalizedPhone = normalizePhoneE164(rawPhone)

    if (cleanName.length < 2) {
      setError('Вкажіть ім’я та прізвище отримувача')
      return
    }
    if (!normalizedPhone) {
      setError('Вкажіть коректний номер телефону (наприклад, +380501234567)')
      return
    }
    if (deliveryMethod === 'nova_poshta' && (!form.city.trim() || !form.np_branch.trim())) {
      setError('Вкажіть місто та відділення Нової Пошти')
      return
    }
    if (deliveryMethod === 'pickup' && !form.store.trim()) {
      setError('Вкажіть магазин для самовивозу')
      return
    }

    setBusy(true)
    setError('')

    const nextShipping: Record<string, string> = {
      ...(shippingAddress ?? {}),
      full_name: cleanName,
      phone: normalizedPhone,
      email: form.email.trim(),
    }

    if (deliveryMethod === 'nova_poshta') {
      nextShipping.delivery_method = 'nova_poshta'
      nextShipping.city = form.city.trim()
      nextShipping.np_branch = form.np_branch.trim()
    } else if (deliveryMethod === 'pickup') {
      nextShipping.delivery_method = 'pickup'
      nextShipping.store = form.store.trim()
    } else {
      nextShipping.city = form.city.trim()
      nextShipping.address = form.address.trim()
      nextShipping.post_code = form.post_code.trim()
    }

    const res = await fetch(`/api/orders/${orderId}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', shipping_address: nextShipping, notes: form.notes.trim() }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => ({}))) as { error?: string }
    if (!res?.ok) {
      setError(errorLabels[json.error ?? ''] ?? json.error ?? 'Помилка збереження')
      setBusy(false)
      return
    }
    setBusy(false)
    setEditOpen(false)
    void fetch(`/api/orders/${orderId}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'updated' }),
    }).catch(() => {})
    router.refresh()
  }

  return (
    <div className="mb-6">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => {
            setError('')
            setEditOpen(true)
          }}
        >
          <Pencil />
          Редагувати
        </Button>
        <Button
          size="sm"
          variant="destructive"
          onClick={() => {
            setError('')
            setCancelOpen(true)
          }}
        >
          <X />
          Скасувати замовлення
        </Button>
      </div>
      {error && !editOpen && !cancelOpen && (
        <p className="mt-2 text-sm text-red-500">{error}</p>
      )}

      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCancelOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-card p-5 shadow-lg ring-1 ring-foreground/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">Скасувати замовлення?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Замовлення буде скасовано. Цю дію неможливо скасувати.
            </p>
            {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCancelOpen(false)}>
                Лишити
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleCancel}
                disabled={busy}
              >
                {busy ? 'Скасування...' : 'Так, скасувати'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-card p-5 shadow-lg ring-1 ring-foreground/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">Редагувати замовлення</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Дані доставки та примітки
            </p>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-full-name">Ім’я та прізвище</Label>
                  <Input
                    id="edit-full-name"
                    value={form.full_name}
                    onChange={(e) => setField('full_name', e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-phone">Телефон</Label>
                  <Input
                    id="edit-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-email">Email</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                  />
                </div>

                {deliveryMethod === 'nova_poshta' ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-city">Місто</Label>
                      <Input
                        id="edit-city"
                        value={form.city}
                        onChange={(e) => setField('city', e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-np-branch">Відділення Нової Пошти</Label>
                      <Input
                        id="edit-np-branch"
                        value={form.np_branch}
                        onChange={(e) => setField('np_branch', e.target.value)}
                        required
                      />
                    </div>
                  </>
                ) : deliveryMethod === 'pickup' ? (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="edit-store">Магазин самовивозу</Label>
                    <Input
                      id="edit-store"
                      value={form.store}
                      onChange={(e) => setField('store', e.target.value)}
                      required
                    />
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-city">Місто</Label>
                      <Input
                        id="edit-city"
                        value={form.city}
                        onChange={(e) => setField('city', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-address">Адреса</Label>
                      <Input
                        id="edit-address"
                        value={form.address}
                        onChange={(e) => setField('address', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-post-code">Поштовий індекс</Label>
                      <Input
                        id="edit-post-code"
                        value={form.post_code}
                        onChange={(e) => setField('post_code', e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-notes">Примітки</Label>
                  <Textarea
                    id="edit-notes"
                    value={form.notes}
                    onChange={(e) => setField('notes', e.target.value)}
                    maxLength={1000}
                    className="min-h-16"
                  />
                </div>
              </div>

              {error && <p className="text-sm text-red-500">{error}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>
                  Скасувати
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Збереження...' : 'Зберегти'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
