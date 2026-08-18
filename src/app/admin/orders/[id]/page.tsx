import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import { OrderStatusForm } from '@/components/admin/order-status-form'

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

export default async function AdminOrderDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: order } = await supabase
    .from('orders')
    .select(`
      id, user_id, status, total, currency, shipping_address, payment_provider,
      payment_status, payment_id, notes, created_at,
      customer_name, customer_email, customer_phone,
      items:order_items(product_name, product_sku, qty, unit_price)
    `)
    .eq('id', id)
    .single()

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, phone')
    .eq('id', order?.user_id)
    .maybeSingle()

  if (!order) notFound()

  const address = order.shipping_address as Record<string, string> | null

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">
        Замовлення #{order.id.slice(0, 8)}
      </h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {new Date(order.created_at).toLocaleString('uk-UA')}
      </p>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border p-4">
          <h2 className="mb-4 font-semibold">Статус</h2>
          <OrderStatusForm orderId={order.id} currentStatus={order.status} labels={statusLabels} />

          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Оплата:</span>
              <span>{order.payment_status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Провайдер:</span>
              <span>{order.payment_provider?.toUpperCase() ?? '—'}</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border p-4">
          <h2 className="mb-4 font-semibold">Клієнт</h2>
          <div className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Ім&apos;я:</span>{' '}
              {order.customer_name ?? profile?.full_name ?? '—'}
            </p>
            <p>
              <span className="text-muted-foreground">Email:</span>{' '}
              {order.customer_email ?? '—'}
            </p>
            <p>
              <span className="text-muted-foreground">Телефон:</span>{' '}
              {order.customer_phone ?? profile?.phone ?? '—'}
            </p>
            {order.user_id && (
              <p className="pt-1 text-xs text-muted-foreground">
                ID користувача: {order.user_id}
              </p>
            )}
          </div>
        </div>

        {address && (
          <div className="rounded-lg border p-4">
            <h2 className="mb-4 font-semibold">Адреса доставки</h2>
            <div className="space-y-1 text-sm">
              <p>{address.full_name}</p>
              <p>{address.phone}</p>
              {address.delivery_method === 'pickup' ? (
                <p>Самовивіз: {address.store}</p>
              ) : address.delivery_method === 'nova_poshta' ? (
                <p>
                  Нова Пошта: {address.city}
                  {address.np_branch ? `, ${address.np_branch}` : ''}
                </p>
              ) : (
                <>
                  <p>{address.city}, {address.address}</p>
                  {address.post_code && <p>{address.post_code}</p>}
                </>
              )}
            </div>
          </div>
        )}

        <div className="rounded-lg border p-4">
          <h2 className="mb-4 font-semibold">Товари</h2>
          <div className="space-y-2">
            {(order.items as { product_name: string; qty: number; unit_price: number }[]).map(
              (item, idx) => (
                <div key={idx} className="flex justify-between text-sm">
                  <span>{item.product_name} x{item.qty}</span>
                  <span>{formatPrice(item.unit_price * item.qty)}</span>
                </div>
              )
            )}
          </div>
          <div className="mt-4 border-t pt-3 text-lg font-bold">
            <div className="flex justify-between">
              <span>Всього:</span>
              <span>{formatPrice(order.total, order.currency)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
