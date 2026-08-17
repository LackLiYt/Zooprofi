import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { formatPrice } from '@/lib/format'
import { statusLabels, statusVariants } from '@/lib/order-labels'

type Order = {
  id: string
  status: string
  total: number
  currency: string
  payment_status: string
  created_at: string
}

export function OrdersSummary({
  orders,
  emptyText,
}: {
  orders: Order[]
  emptyText: string
}) {
  if (orders.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>
  }

  return (
    <div className="divide-y">
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/orders/${order.id}`}
          className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-muted/40"
        >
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
        </Link>
      ))}
    </div>
  )
}