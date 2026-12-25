import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatKyivDateTime, formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { OrderStatusForm } from '@/components/admin/order-status-form'
import { OrderShipmentForm } from '@/components/admin/order-shipment-form'
import type { OrderShipmentRow } from '@/lib/admin/actions'
import {
  notificationEventLabels,
  notificationStatusLabels,
  orderSourceLabels,
  paymentMethodLabels,
  statusLabels,
} from '@/lib/order-labels'

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminOrderDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: order }, { data: history }, { data: notifications }, { data: shipments }, { data: paymentTxs }] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        id, user_id, status, subtotal, discount_amount, total, currency, shipping_address, payment_method, payment_provider,
        payment_status, payment_id, tracking_number, delivery_fee, notes, created_at,
        customer_name, customer_email, customer_phone,
        items:order_items(product_name, product_sku, qty, unit_price)
      `)
      .eq('id', id)
      .single(),
    supabase
      .from('order_status_history')
      .select('id, old_status, new_status, changed_by, source, note, created_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('notification_log')
      .select('id, channel, event_type, recipient_chat_id, status, attempts, last_error, created_at, sent_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('order_shipments')
      .select('id, order_id, carrier, tracking_number, delivery_fee, status, shipped_at, delivered_at, notes, updated_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .returns<OrderShipmentRow[]>(),
    supabase
      .from('payment_transactions')
      .select('id, provider, external_id, amount, currency, status, reason_code, created_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const { data: profile } = order?.user_id
    ? await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', order.user_id)
        .maybeSingle()
    : { data: null }

  if (!order) notFound()

  const address = order.shipping_address as Record<string, string> | null
  const actorIds = Array.from(
    new Set((history ?? []).map((h) => h.changed_by).filter(Boolean) as string[])
  )
  const actorMap = new Map<string, string>()
  if (actorIds.length > 0) {
    const { data: actors } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', actorIds)
    for (const a of actors ?? []) {
      if (a.full_name) actorMap.set(a.id, a.full_name)
    }
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">
        Замовлення #{order.id.slice(0, 8)}
      </h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {formatKyivDateTime(order.created_at)}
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
              <span className="text-muted-foreground">Спосіб:</span>
              <span>
                {(order.payment_method && paymentMethodLabels[order.payment_method]) ??
                  order.payment_provider?.toUpperCase() ??
                  '—'}
              </span>
            </div>
            {order.payment_id && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">ID платежу:</span>
                <span className="font-mono text-xs">{order.payment_id}</span>
              </div>
            )}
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
              {order.notes && (
                <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                  Примітка клієнта: {order.notes}
                </p>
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
                  <span>{item.product_name} × {item.qty}</span>
                  <span>{formatPrice(item.unit_price * item.qty)}</span>
                </div>
              )
            )}
          </div>
          {Number(order.discount_amount ?? 0) > 0 && (
            <div className="mt-3 space-y-1 border-t pt-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Сума товарів:</span>
                <span>{formatPrice(Number(order.subtotal ?? order.total), order.currency)}</span>
              </div>
              <div className="flex justify-between text-brand-dark">
                <span>Знижка за промокодом:</span>
                <span>−{formatPrice(Number(order.discount_amount), order.currency)}</span>
              </div>
            </div>
          )}
          <div className="mt-4 border-t pt-3 text-lg font-bold">
            <div className="flex justify-between">
              <span>Всього:</span>
              <span>{formatPrice(order.total, order.currency)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border p-4 md:col-span-2">
          <h2 className="mb-3 font-semibold">Доставка та ТТН</h2>
          <OrderShipmentForm
            orderId={order.id}
            defaultCarrier={address?.delivery_method === 'pickup' ? 'pickup' : 'nova_poshta'}
            shipment={shipments?.[0] ?? null}
          />
        </div>

        <div className="rounded-lg border p-4 md:col-span-2">
          <h2 className="mb-3 font-semibold">Транзакції оплати</h2>
          {(paymentTxs ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Платіжних транзакцій ще не зафіксовано.</p>
          ) : (
            <div className="divide-y text-sm">
              {(paymentTxs ?? []).map((tx) => (
                <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">
                      {tx.provider.toUpperCase()} · {formatPrice(Number(tx.amount), tx.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatKyivDateTime(tx.created_at)}
                      {tx.external_id ? ` · ID: ${tx.external_id}` : ''}
                      {tx.reason_code ? ` · код: ${tx.reason_code}` : ''}
                    </p>
                  </div>
                  <Badge variant={tx.status === 'approved' || tx.status === 'settled' ? 'default' : tx.status === 'declined' || tx.status === 'expired' ? 'destructive' : 'secondary'}>
                    {tx.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border p-4 md:col-span-2">
          <h2 className="mb-3 font-semibold">Історія змін статусу</h2>
          {(history ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Записів ще немає.</p>
          ) : (
            <div className="divide-y text-sm">
              {(history ?? []).map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">
                      {entry.old_status ? `${statusLabels[entry.old_status] ?? entry.old_status} → ` : ''}
                      {statusLabels[entry.new_status] ?? entry.new_status}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {orderSourceLabels[entry.source] ?? entry.source}
                      {entry.changed_by && actorMap.get(entry.changed_by)
                        ? ` · ${actorMap.get(entry.changed_by)}`
                        : ''}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Date(entry.created_at).toLocaleString('uk-UA')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border p-4 md:col-span-2">
          <h2 className="mb-3 font-semibold">Лог сповіщень</h2>
          {(notifications ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Сповіщень по цьому замовленню ще не було.</p>
          ) : (
            <div className="divide-y text-sm">
              {(notifications ?? []).map((n) => (
                <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">
                      {notificationEventLabels[n.event_type] ?? n.event_type}{' '}
                      <span className="text-xs text-muted-foreground">({n.channel.toUpperCase()})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(n.sent_at ?? n.created_at).toLocaleString('uk-UA')} · спроб: {n.attempts}
                      {n.recipient_chat_id ? ` · chat ${n.recipient_chat_id}` : ''}
                      {n.last_error ? ` · ${n.last_error}` : ''}
                    </p>
                  </div>
                  <Badge variant={n.status === 'sent' ? 'default' : n.status === 'failed' ? 'destructive' : 'secondary'}>
                    {notificationStatusLabels[n.status] ?? n.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
