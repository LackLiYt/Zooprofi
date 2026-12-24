import { getCurrentOrders } from '@/lib/queries/orders'
import { OrdersSummary } from '@/components/orders-summary'

export default async function AccountOrdersPage() {
  const orders = await getCurrentOrders()

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Мої замовлення
        </h1>
        {orders.length > 0 && (
          <span className="text-sm text-muted-foreground">Усього: {orders.length}</span>
        )}
      </div>

      <OrdersSummary orders={orders} emptyText="Замовлень ще немає" />
    </div>
  )
}
