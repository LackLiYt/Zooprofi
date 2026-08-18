'use client'

import { useRouter } from 'next/navigation'
import { useCart } from '@/context/cart'
import { Button } from '@/components/ui/button'

interface BuyNowButtonProps {
  productId: number
  slug: string
  name: string
  price: number
  image: string | null
  stockQty: number
}

export function BuyNowButton({
  productId,
  slug,
  name,
  price,
  image,
  stockQty,
}: BuyNowButtonProps) {
  const { addItem } = useCart()
  const router = useRouter()

  if (stockQty <= 0) {
    return <Button disabled>Купити зараз</Button>
  }

  return (
    <Button
      size="lg"
      variant="outline"
      onClick={() => {
        addItem({ productId, slug, name, price, image, qty: 1, maxQty: stockQty })
        router.push('/checkout')
      }}
    >
      Купити зараз
    </Button>
  )
}