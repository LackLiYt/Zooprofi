'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Repeat } from 'lucide-react'
import type { RepeatCartItem } from '@/lib/queries/orders'
import { useCart } from '@/context/cart'
import { Button } from '@/components/ui/button'

export function RepeatOrderButton({ items }: { items: RepeatCartItem[] }) {
  const { addItem } = useCart()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  if (items.length === 0) return null

  function handleRepeat() {
    setBusy(true)
    for (const item of items) addItem(item)
    router.push('/checkout')
  }

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={handleRepeat}
      title="Додати всі товари з цього замовлення і перейти до оформлення"
      className="gap-1.5"
    >
      <Repeat size={14} />
      Повторити
    </Button>
  )
}