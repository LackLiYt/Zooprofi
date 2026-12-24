import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { OrderStatusForm } from '@/components/admin/order-status-form'
import { statusLabels } from '@/lib/order-labels'

interface Props {
  params: Promise<{ id: string }>
}

const sourceLabels: Record<string, string> = {
  web: 'Сайт',
  admin: 'Адмінка',
  telegram_bot: 'Telegram-бот',
  system: 'Система',
}

const notificationStatusLabels: Record<string, string> = {
  pending: 'В черзі',
  sending: 'Надсилається',
  sent: 'Надіслано',
  failed: 'Помилка',
  skipped: 'Пропущено',
}

export default async function AdminOrderDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: order }, { data: history }, { data: notifications }] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        id, user_id, status, total, currency, shipping_address, payment_provider,
        payment_status, payment_id, notes, created_at,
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
                      {sourceLabels[entry.source] ?? entry.source}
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
                      {n.event_type} <span className="text-xs text-muted-foreground">({n.channel})</span>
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
