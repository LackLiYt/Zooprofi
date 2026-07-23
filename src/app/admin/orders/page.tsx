import Link from 'next/link'
import { getAdminOrders } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

const statusLabels: Record<string, string> = {
  pending: 'Очікує',
  confirmed: 'Підтверджено',
  processing: 'В обробці',
  shipped: 'Відправлено',
  delivered: 'Доставлено',
  cancelled: 'Скасовано',
  refunded: 'Повернено',
}

const statusVariants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  pending: 'secondary',
  confirmed: 'outline',
  processing: 'default',
  shipped: 'default',
  delivered: 'default',
  cancelled: 'destructive',
  refunded: 'outline',
}

export default async function AdminOrdersPage() {
  const orders = await getAdminOrders()

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Замовлення</h1>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>ID</TableHead>
            <TableHead>Клієнт</TableHead>
            <TableHead className="text-right">Сума</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead>Оплата</TableHead>
            <TableHead>Дата</TableHead>
            <TableHead>Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((order: any) => (
            <TableRow key={order.id}>
              <TableCell className="font-mono text-xs">
                #{order.id.slice(0, 8)}
              </TableCell>
              <TableCell>
                {order.profiles?.full_name ?? order.profiles?.email ?? '—'}
              </TableCell>
              <TableCell className="text-right">
                {formatPrice(order.total, order.currency)}
              </TableCell>
              <TableCell>
                <Badge variant={statusVariants[order.status] ?? 'outline'}>
                  {statusLabels[order.status] ?? order.status}
                </Badge>
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {order.payment_status}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {new Date(order.created_at).toLocaleDateString('uk-UA')}
              </TableCell>
              <TableCell>
                <Link href={`/admin/orders/${order.id}`} className="text-sm font-medium text-primary hover:underline">
                  Деталі
                </Link>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
