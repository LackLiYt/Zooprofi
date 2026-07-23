import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'

interface Props {
  params: Promise<{ id: string }>
}

const statusLabels: Record<string, string> = {
  pending: 'Очікує підтвердження',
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

const paymentLabels: Record<string, string> = {
  pending: 'Очікує оплати',
  paid: 'Оплачено',
  failed: 'Помилка',
  refunded: 'Повернено',
}

export default async function OrderPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) notFound()

  const { data: order } = await supabase
    .from('orders')
    .select(`
      id, status, total, currency, shipping_address, payment_provider,
      payment_status, created_at, notes,
      items:order_items(id, product_name, product_sku, qty, unit_price)
    `)
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!order) notFound()

  const address = order.shipping_address as Record<string, string> | null

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Замовлення #{order.id.slice(0, 8)}</h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Створено: {new Date(order.created_at).toLocaleDateString('uk-UA')}
      </p>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">Статус</h2>
          <Badge variant={statusVariants[order.status] ?? 'outline'}>
            {statusLabels[order.status] ?? order.status}
          </Badge>
        </div>
        <div className="rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">Оплата</h2>
          <Badge variant={order.payment_status === 'paid' ? 'default' : 'secondary'}>
            {paymentLabels[order.payment_status] ?? order.payment_status}
          </Badge>
          <p className="mt-1 text-sm text-muted-foreground">
            {order.payment_provider?.toUpperCase()}
          </p>
        </div>
      </div>

      {address && (
        <div className="mb-6 rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">Адреса доставки</h2>
          <p className="text-sm text-muted-foreground">
            {address.full_name}<br />
            {address.phone}<br />
            {address.city}, {address.address}
            {address.post_code ? `, ${address.post_code}` : ''}
          </p>
        </div>
      )}

      <div className="mb-6 rounded-lg border p-4">
        <h2 className="mb-4 font-semibold">Товари</h2>
        <div className="space-y-3">
          {(order.items as any[]).map((item: any) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>
                {item.product_name} x{item.qty}
              </span>
              <span>{formatPrice(item.unit_price * item.qty)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 border-t pt-3 text-lg font-bold">
          <div className="flex justify-between">
            <span>Всього:</span>
            <span>{formatPrice(order.total, order.currency)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
