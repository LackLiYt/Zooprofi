'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteLocation } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'

export function DeleteLocationButton({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="space-y-1">
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={pending}
        className="text-red-600 hover:text-red-700"
        onClick={() => {
          if (!window.confirm(`Видалити магазин «${name}»?`)) return
          setError(null)
          startTransition(async () => {
            try {
              await deleteLocation(id)
              router.refresh()
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Помилка видалення')
            }
          })
        }}
      >
        {pending ? '...' : 'Видалити'}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
