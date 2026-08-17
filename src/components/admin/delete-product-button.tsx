'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProduct } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'

export function DeleteProductButton({ id }: { id: number }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <Button
      type="button"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (!confirm('Видалити товар?')) return
        startTransition(async () => {
          await deleteProduct(id)
          router.push('/admin/products')
          router.refresh()
        })
      }}
    >
      {pending ? 'Видалення...' : 'Видалити'}
    </Button>
  )
}