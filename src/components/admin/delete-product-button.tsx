'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProduct } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'

export function DeleteProductButton({ id }: { id: number }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="destructive"
        disabled={pending}
        onClick={() => {
          if (!confirm('Видалити товар?')) return
          setError(null)
          startTransition(async () => {
            try {
              await deleteProduct(id)
              router.push('/admin/products')
              router.refresh()
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Помилка видалення товару')
            }
          })
        }}
      >
        {pending ? 'Видалення...' : 'Видалити'}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
