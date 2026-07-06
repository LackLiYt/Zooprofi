import Link from 'next/link'
import { getAdminOrders } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'

export default async function AdminOrdersPage() {
  const orders = await getAdminOrders()

  const statusLabels: Record<string, string> = {
    pending: 'Очікує',
    confirmed: 'Підтверджено',
    processing: 'В обробці',
    shipped: 'Відправлено',
    delivered: 'Доставлено',
    cancelled: 'Скасовано',
    refunded: 'Повернено',
  }

  const statusColors: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-700',
    confirmed: 'bg-blue-100 text-blue-700',
    processing: 'bg-purple-100 text-purple-700',
    shipped: 'bg-indigo-100 text-indigo-700',
    delivered: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
    refunded: 'bg-gray-100 text-gray-700',
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Замовлення</h1>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="px-4 py-3 text-left">ID</th>
              <th className="px-4 py-3 text-left">Клієнт</th>
              <th className="px-4 py-3 text-right">Сума</th>
              <th className="px-4 py-3 text-left">Статус</th>
              <th className="px-4 py-3 text-left">Оплата</th>
              <th className="px-4 py-3 text-left">Дата</th>
              <th className="px-4 py-3 text-left">Дії</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order: any) => (
              <tr key={order.id} className="border-t">
                <td className="px-4 py-3 font-mono text-xs">
                  #{order.id.slice(0, 8)}
                </td>
                <td className="px-4 py-3">
                  {order.profiles?.full_name ?? order.profiles?.email ?? '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  {formatPrice(order.total, order.currency)}
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusColors[order.status] ?? ''}`}>
                    {statusLabels[order.status] ?? order.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {order.payment_status}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {new Date(order.created_at).toLocaleDateString('uk-UA')}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="text-primary hover:underline"
                  >
                    Деталі
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
