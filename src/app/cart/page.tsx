'use client'

import { useCart } from '@/context/cart'
import Link from 'next/link'
import { formatPrice } from '@/lib/format'

export default function CartPage() {
  const { state, removeItem, updateQty, totalPrice, totalItems } = useCart()

  if (state.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="mb-4 text-2xl font-bold">Кошик порожній</h1>
        <p className="mb-8 text-muted-foreground">
          Додайте товари до кошика, щоб зробити замовлення.
        </p>
        <Link
          href="/search"
          className="rounded-md bg-primary px-6 py-2 text-sm font-medium text-primary-foreground"
        >
          До каталогу
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-8 text-2xl font-bold">Кошик ({totalItems} товарів)</h1>

      <div className="mb-8 space-y-4">
        {state.items.map((item) => (
          <div key={item.productId} className="flex items-center gap-4 rounded-lg border p-4">
            <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md bg-muted">
              {item.image ? (
                <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                  Немає фото
                </div>
              )}
            </div>

            <div className="flex-1">
              <Link
                href={`/products/${item.slug}`}
                className="font-medium hover:underline"
              >
                {item.name}
              </Link>
              <p className="text-sm text-muted-foreground">
                {formatPrice(item.price)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => updateQty(item.productId, item.qty - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border text-sm"
                disabled={item.qty <= 1}
              >
                -
              </button>
              <span className="w-8 text-center text-sm">{item.qty}</span>
              <button
                onClick={() => updateQty(item.productId, item.qty + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border text-sm"
                disabled={item.qty >= item.maxQty}
              >
                +
              </button>
            </div>

            <p className="w-24 text-right font-medium">
              {formatPrice(item.price * item.qty)}
            </p>

            <button
              onClick={() => removeItem(item.productId)}
              className="text-sm text-red-500 hover:underline"
            >
              Видалити
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-lg border p-4">
        <div className="mb-2 flex justify-between text-lg font-semibold">
          <span>Загалом:</span>
          <span>{formatPrice(totalPrice)}</span>
        </div>
        <Link
          href="/checkout"
          className="mt-4 block w-full rounded-md bg-primary py-3 text-center text-sm font-medium text-primary-foreground"
        >
          Оформити замовлення
        </Link>
      </div>
    </div>
  )
}
