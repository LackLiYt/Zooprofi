'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Copy, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/cart'
import { Button } from '@/components/ui/button'

interface ApplyPromoButtonProps {
  code: string
  discountType: string
  discountValue: number
  description?: string | null
}

export function ApplyPromoButton({
  code,
  discountType,
  discountValue,
  description,
}: ApplyPromoButtonProps) {
  const { state, setAppliedPromo } = useCart()
  const router = useRouter()
  const [copied, setCopied] = useState(false)

  function handleCopy() {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  function handleApply() {
    setAppliedPromo({
      code,
      discountAmount: 0,
      discountType,
      discountValue,
      description: description ?? null,
      isPersonalized: true,
    })
    router.push(state.items.length > 0 ? '/cart' : '/promotions')
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        onClick={handleApply}
        className="gap-1.5 bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
      >
        <ShoppingCart size={14} />
        Застосувати
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={handleCopy} className="gap-1.5">
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? 'Скопійовано' : 'Копіювати'}
      </Button>
    </div>
  )
}
