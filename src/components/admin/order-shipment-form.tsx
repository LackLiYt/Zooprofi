'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { upsertOrderShipment, type OrderShipmentRow } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const CARRIER_OPTIONS = [
  { value: 'nova_poshta', label: 'Нова Пошта' },
  { value: 'pickup', label: 'Самовивіз' },
  { value: 'courier', label: 'Кур’єр' },
  { value: 'ukrposhta', label: 'Укрпошта' },
] as const

const SHIPMENT_STATUS_OPTIONS = [
  { value: 'preparing', label: 'Готується' },
  { value: 'ready_for_pickup', label: 'Готово до видачі' },
  { value: 'in_transit', label: 'У дорозі' },
  { value: 'delivered', label: 'Доставлено' },
  { value: 'returned', label: 'Повернено' },
  { value: 'cancelled', label: 'Скасовано' },
] as const

export function OrderShipmentForm({
  orderId,
  defaultCarrier,
  shipment,
}: {
  orderId: string
  defaultCarrier: string
  shipment: OrderShipmentRow | null
}) {
  const router = useRouter()
  const [carrier, setCarrier] = useState<string>(shipment?.carrier ?? defaultCarrier)
  const [status, setStatus] = useState<string>(shipment?.status ?? 'preparing')
  const [trackingNumber, setTrackingNumber] = useState(shipment?.tracking_number ?? '')
  const [deliveryFee, setDeliveryFee] = useState(String(shipment?.delivery_fee ?? 0))
  const [notes, setNotes] = useState(shipment?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        setSaved(false)
        startTransition(async () => {
          try {
            await upsertOrderShipment(orderId, {
              carrier,
              status,
              trackingNumber: trackingNumber || null,
              deliveryFee: Number(deliveryFee) || 0,
              notes: notes || null,
            })
            setSaved(true)
            router.refresh()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Помилка збереження відправлення')
          }
        })
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          <span>Перевізник</span>
          <select
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            disabled={pending}
            className="flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {CARRIER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          <span>Статус відправлення</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            disabled={pending}
            className="flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {SHIPMENT_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          <span>Номер ТТН</span>
          <Input
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            placeholder="2045..."
            disabled={pending}
          />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted-foreground">
          <span>Вартість доставки (грн)</span>
          <Input
            type="number"
            min="0"
            step="0.01"
            value={deliveryFee}
            onChange={(e) => setDeliveryFee(e.target.value)}
            disabled={pending}
          />
        </label>
      </div>
      <label className="block space-y-1 text-xs font-medium text-muted-foreground">
        <span>Примітка</span>
        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Коментар щодо доставки..."
          disabled={pending}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? 'Збереження...' : 'Зберегти відправлення'}
        </Button>
        {saved && <span className="text-xs text-green-700">Збережено</span>}
        {error && <span className="text-xs text-destructive">{error}</span>}
      </div>
    </form>
  )
}
