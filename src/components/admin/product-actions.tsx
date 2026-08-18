'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus, Power } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { adjustStock, toggleProductActive } from '@/lib/admin/actions'

export function ProductActions({
  id,
  stockQty,
}: {
  id: number
  stockQty: number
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
    <div className="flex items-center justify-center gap-1">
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
    </div>
  )
}

export function ProductToggle({
  id,
  isActive,
}: {
  id: number
  isActive: boolean
}) {
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  async function toggle() {
    setBusy(true)
    try {
      await toggleProductActive(id, !isActive)
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      variant="outline"
      size="xs"
      disabled={busy}
      onClick={toggle}
      className={cn(
        'gap-1 border-transparent',
        isActive
          ? 'bg-secondary text-secondary-foreground hover:border-red-200 hover:bg-red-100 hover:text-red-700'
          : 'bg-red-50 text-red-700 hover:bg-red-100'
      )}
    >
      <Power size={12} />
      {isActive ? 'Активний' : 'Вимкнено'}
    </Button>
  )
}