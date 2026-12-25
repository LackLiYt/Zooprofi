'use client'

import { useState, useTransition } from 'react'
import { updateOrderStatus } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'

export function OrderStatusForm({
  orderId,
  currentStatus,
  labels,
}: {
  orderId: string
  currentStatus: string
  labels: Record<string, string>
}) {
  const [status, setStatus] = useState(currentStatus)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      action={(formData) => {
        const newStatus = formData.get('status') as string
        setError(null)
        startTransition(async () => {
          try {
            await updateOrderStatus(orderId, newStatus)
            setStatus(newStatus)
          } catch (err) {
            setStatus(currentStatus)
            setError(err instanceof Error ? err.message : 'Помилка оновлення')
          }
        })
      }}
      className="flex gap-2"
    >
      <select
        name="status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        disabled={pending}
        className="select-control h-8 flex-1 pl-3 py-1 text-sm"
      >
        {Object.entries(labels).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Оновлення...' : 'Оновити'}
      </Button>
      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}
    </form>
  )
}