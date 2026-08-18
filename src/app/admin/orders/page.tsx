import Link from 'next/link'
import { getAdminOrders } from '@/lib/admin/actions'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search } from 'lucide-react'
import { AdminTableRow } from '@/components/admin/admin-table-row'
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

interface Props {
  searchParams: Promise<{ q?: string }>
}

interface AdminOrderRow {
  id: string
  status: string
  total: number
  currency?: string
  payment_status?: string | null
  payment_provider?: string | null
  created_at: string
  customer_name?: string | null
  customer_email?: string | null
  customer_phone?: string | null
  profiles?: { full_name?: string | null; phone?: string | null } | null
}

export default async function AdminOrdersPage({ searchParams }: Props) {
  const { q } = await searchParams
  const orders = (await getAdminOrders()) as AdminOrderRow[]

  const query = (q ?? '').trim().toLowerCase()
  const filtered = query
    ? orders.filter((order) =>
        [
          order.customer_name,
          order.customer_email,
          order.customer_phone,
          order.profiles?.full_name,
          order.id,
          `#${order.id.slice(0, 8)}`,
        ].some((v) => (v ?? '').toLowerCase().includes(query))
      )
    : orders

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Замовлення</h1>

      <form method="get" className="mb-4 max-w-md">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q ?? ''}
            placeholder="Пошук за клієнтом, email, телефоном або ID..."
            className="pl-9"
          />
        </div>
      </form>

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
          {filtered.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground">
                Нічого не знайдено
              </TableCell>
            </TableRow>
          )}
          {filtered.map((order) => (
            <AdminTableRow key={order.id} href={`/admin/orders/${order.id}`}>
              <TableCell className="font-mono text-xs">
                #{order.id.slice(0, 8)}
              </TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span>{order.customer_name ?? order.profiles?.full_name ?? '—'}</span>
                  {order.customer_email && (
                    <span className="text-xs text-muted-foreground">{order.customer_email}</span>
                  )}
                </div>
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
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/admin/orders/${order.id}`} />}
                >
                  Деталі
                </Button>
              </TableCell>
            </AdminTableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
