'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus, Trash2, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  adjustStock,
  toggleProductActive,
  deleteProduct,
} from '@/lib/admin/actions'

export function ProductActions({
  id,
  stockQty,
  isActive,
}: {
  id: number
  stockQty: number
  isActive: boolean
}) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="xs"
        title="Зменшити залишок"
        disabled={busy || stockQty <= 0}
        onClick={() => run(() => adjustStock(id, -1))}
      >
        <Minus size={12} />
      </Button>
      <span className="w-10 text-center text-sm font-medium tabular-nums">
        {stockQty}
      </span>
      <Button
        variant="outline"
        size="xs"
        title="Збільшити залишок"
        disabled={busy}
        onClick={() => run(() => adjustStock(id, 1))}
      >
        <Plus size={12} />
      </Button>
      <Button
        variant="outline"
        size="xs"
        title={isActive ? 'Вимкнути' : 'Увімкнути'}
        disabled={busy}
        onClick={() => run(() => toggleProductActive(id, !isActive))}
      >
        {isActive ? <Check size={12} /> : <X size={12} />}
      </Button>
      <Button
        variant="outline"
        size="xs"
        className="text-red-600 hover:bg-red-50 hover:text-red-700"
        title="Видалити"
        disabled={busy}
        onClick={() => {
          if (confirm('Видалити товар?')) {
            run(() => deleteProduct(id))
          }
        }}
      >
        <Trash2 size={12} />
      </Button>
    </div>
  )
}