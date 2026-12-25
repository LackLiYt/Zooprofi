import Link from 'next/link'
import { getAdminDashboard } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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

export default async function AdminDashboard() {
  const stats = await getAdminDashboard()

const cards = [
  { title: 'Товари', value: stats.productsCount, sub: `${stats.activeCount} активних`, href: '/admin/products' },
  { title: 'Акції', value: stats.onSaleCount, sub: 'товарів зі знижкою', href: '/admin/promotions' },
  { title: 'Замовлення', value: stats.ordersCount, sub: 'всього', href: '/admin/orders' },
  { title: 'Користувачі', value: stats.usersCount, sub: 'клієнтів', href: '/admin/users' },
]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Панель адміністратора</h1>
        <div className="text-2xl font-bold text-green-600">
          {formatPrice(stats.revenue)}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ title, value, sub, href }) => (
          <Link key={title} href={href} className="block transition-transform hover:-translate-y-0.5">
            <Card size="sm" className="h-full transition-shadow hover:shadow-md">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{value}</p>
                <p className="text-xs text-muted-foreground">{sub}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Низький залишок</CardTitle>
            <Link href="/admin/products" className="text-sm font-medium text-primary hover:underline">
              Всі товари
            </Link>
          </CardHeader>
          <CardContent>
            {stats.lowStock.length === 0 ? (
              <p className="text-sm text-muted-foreground">Все в наявності.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Назва</TableHead>
                    <TableHead className="text-right">Залишок</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.lowStock.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          {p.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className={p.stock_qty <= 0 ? 'text-red-500 font-medium' : 'text-amber-600 font-medium'}>
                          {p.stock_qty}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Останні замовлення</CardTitle>
            <Link href="/admin/orders" className="text-sm font-medium text-primary hover:underline">
              Всі замовлення
            </Link>
          </CardHeader>
          <CardContent>
            {stats.recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">Замовлень ще немає.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Клієнт</TableHead>
                    <TableHead className="text-right">Сума</TableHead>
                    <TableHead>Статус</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>
                        {order.customer_name ?? order.profiles?.full_name ?? '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatPrice(order.total, order.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {statusLabels[order.status] ?? order.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}