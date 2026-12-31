import Link from 'next/link'
import type { AccountOrder } from '@/lib/queries/orders'
import { Badge } from '@/components/ui/badge'
import { formatPrice } from '@/lib/format'
import { statusLabels, statusVariants } from '@/lib/order-labels'
import { pluralizeProducts } from '@/lib/cart/utils'
import { RepeatOrderButton } from '@/components/repeat-order-button'

const deliveryLabels: Record<string, string> = {
  pickup: 'Самовивіз',
  nova_poshta: 'Нова Пошта',
  courier: 'Кур’єр',
  delivery: 'Доставка',
}

export function OrdersSummary({
  orders,
  emptyText,
}: {
  orders: AccountOrder[]
  emptyText: string
}) {
  if (orders.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>
  }

  return (
    <div className="divide-y">
      {orders.map((order) => {
        const names = order.itemNames
        const delivery = deliveryLabels[order.deliveryMethod ?? ''] ?? order.deliveryMethod
        return (
          <div
            key={order.id}
            className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
          >
            <Link
              href={`/orders/${order.id}`}
              className="min-w-0 flex-1 rounded-lg transition-colors hover:bg-muted/40"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium whitespace-nowrap">
                  Замовлення #{order.id.slice(0, 8)}
                </p>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatPrice(order.total, order.currency)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Badge variant={statusVariants[order.status] ?? 'outline'}>
                  {statusLabels[order.status] ?? order.status}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {new Date(order.created_at).toLocaleDateString('uk-UA')}
                </span>
              </div>
              <div className="mt-1.5 truncate text-xs text-muted-foreground">
                {order.itemsCount} {pluralizeProducts(order.itemsCount)} · {names.slice(0, 3).join(', ')}
                {names.length > 3 ? '…' : ''}
                {delivery ? ` · ${delivery}` : ''}
              </div>
            </Link>
            <div className="flex justify-end sm:shrink-0">
              <RepeatOrderButton items={order.repeatItems} />
            </div>
          </div>
        )
      })}
    </div>
  )
}