import { getCurrentOrders } from '@/lib/queries/orders'
import { OrdersSummary } from '@/components/orders-summary'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AccountOrdersPage() {
  const orders = await getCurrentOrders()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">Мої замовлення</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Усі замовлення</CardTitle>
        </CardHeader>
        <CardContent>
          <OrdersSummary
            orders={orders}
            emptyText="Замовлень ще немає"
          />
        </CardContent>
      </Card>
    </div>
  )
}