'use client'

import { useState } from 'react'
import { useCart } from '@/context/cart'
import { Button } from '@/components/ui/button'

interface AddToCartButtonProps {
  productId: number
  slug: string
  name: string
  price: number
  image: string | null
  stockQty: number
}

export function AddToCartButton({
  productId,
  slug,
  name,
  price,
  image,
  stockQty,
}: AddToCartButtonProps) {
  const { addItem } = useCart()
  const [added, setAdded] = useState(false)

  if (stockQty <= 0) {
    return <Button disabled>Немає в наявності</Button>
  }

  return (
    <Button
      size="lg"
      onClick={() => {
        addItem({ productId, slug, name, price, image, qty: 1, maxQty: stockQty })
        setAdded(true)
        setTimeout(() => setAdded(false), 2000)
      }}
    >
      {added ? 'Додано ✓' : 'В корзину'}
    </Button>
  )
}