import Link from 'next/link'
import type { AccountOrder } from '@/lib/queries/orders'
import { Badge } from '@/components/ui/badge'
import { formatPrice } from '@/lib/format'
import { statusLabels, statusVariants } from '@/lib/order-labels'
import { RepeatOrderButton } from '@/components/repeat-order-button'

const deliveryLabels: Record<string, string> = {
  pickup: 'Самовивіз',
  nova_poshta: 'Нова Пошта',
  courier: 'Кур’єр',
  delivery: 'Доставка',
}

function plural(n: number) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'товар'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'товари'
  return 'товарів'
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
          <div key={order.id} className="flex items-center justify-between gap-3 py-2.5">
            <Link
              href={`/orders/${order.id}`}
              className="min-w-0 flex-1 rounded-lg transition-colors hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    Замовлення #{order.id.slice(0, 8)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(order.created_at).toLocaleDateString('uk-UA')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge variant={statusVariants[order.status] ?? 'outline'}>
                    {statusLabels[order.status] ?? order.status}
                  </Badge>
                  <span className="text-sm font-semibold">
                    {formatPrice(order.total, order.currency)}
                  </span>
                </div>
              </div>
              <div className="mt-1 truncate text-xs text-muted-foreground">
                {order.itemsCount} {plural(order.itemsCount)} · {names.slice(0, 3).join(', ')}
                {names.length > 3 ? '…' : ''}
                {delivery ? ` · ${delivery}` : ''}
              </div>
            </Link>
            <RepeatOrderButton items={order.repeatItems} />
          </div>
        )
      })}
    </div>
  )
}