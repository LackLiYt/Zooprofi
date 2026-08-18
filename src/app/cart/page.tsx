'use client'

import { useCart } from '@/context/cart'
import Image from 'next/image'
import Link from 'next/link'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'

export default function CartPage() {
  const { state, removeItem, updateQty, totalPrice, totalItems } = useCart()

  if (state.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="mb-4 text-3xl font-bold">Кошик порожній</h1>
        <p className="mb-8 text-base text-muted-foreground">
          Додайте товари до кошика, щоб зробити замовлення.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/search">
            <Button size="lg">До каталогу</Button>
          </Link>
          <Link href="/">
            <Button size="lg" variant="outline">На головну</Button>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-8 text-3xl font-bold">Кошик ({totalItems} товарів)</h1>

      <div className="mb-8 space-y-4">
        {state.items.map((item) => (
          <div key={item.productId} className="flex items-center gap-4 rounded-lg border p-4">
            <div className="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-md bg-muted">
              {item.image ? (
                <Image
                  src={item.image}
                  alt={item.name}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                  Немає фото
                </div>
              )}
            </div>

            <div className="flex-1">
              <Link
                href={`/products/${item.slug}`}
                className="text-lg font-semibold hover:underline"
              >
                {item.name}
              </Link>
              <p className="text-base text-muted-foreground">
                {formatPrice(item.price)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon-xs"
                onClick={() => updateQty(item.productId, item.qty - 1)}
                disabled={item.qty <= 1}
              >
                -
              </Button>
              <span className="w-8 text-center text-base">{item.qty}</span>
              <Button
                variant="outline"
                size="icon-xs"
                onClick={() => updateQty(item.productId, item.qty + 1)}
                disabled={item.qty >= item.maxQty}
              >
                +
              </Button>
            </div>

            <p className="w-24 text-right font-medium">
              {formatPrice(item.price * item.qty)}
            </p>

            <Button
              variant="link"
              size="xs"
              onClick={() => removeItem(item.productId)}
              className="text-red-500"
            >
              Видалити
            </Button>
          </div>
        ))}
      </div>

      <div className="rounded-lg border p-4">
        <div className="mb-2 flex justify-between text-xl font-semibold">
          <span>Загалом:</span>
          <span>{formatPrice(totalPrice)}</span>
        </div>
        <Link href="/checkout">
          <Button className="mt-4 w-full">Оформити замовлення</Button>
        </Link>
      </div>
    </div>
  )
}
