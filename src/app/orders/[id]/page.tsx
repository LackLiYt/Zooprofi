import { notFound } from 'next/navigation'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { OrderActions } from '@/components/order-actions'
import { RepeatOrderButton } from '@/components/repeat-order-button'
import { statusLabels, statusVariants, paymentLabels } from '@/lib/order-labels'

interface Props {
  params: Promise<{ id: string }>
}

export default async function OrderPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const cookieStore = await cookies()

  const { data: { user } } = await supabase.auth.getUser()

  const { data: order } = await supabase
    .from('orders')
    .select(`
      id, status, total, currency, shipping_address, payment_provider,
      payment_status, created_at, notes, user_id, guest_token,
      items:order_items(id, product_name, product_sku, qty, unit_price)
    `)
    .eq('id', id)
    .single()

  const guestToken = cookieStore.get(`zooprofi_order_${id}`)?.value

  const allowed =
    order &&
    ((user && order.user_id === user.id) ||
      (!user && order.user_id === null && order.guest_token !== null && order.guest_token === guestToken))

  if (!order || !allowed) notFound()

  const items = order.items as
    | { id: number; product_name: string; product_sku: string; qty: number; unit_price: number }[]
    | undefined

  const skus = Array.from(new Set((items ?? []).map((i) => i.product_sku)))
  const productsBySku = new Map<
    string,
    { id: number; slug: string; name: string; price: number; images: string[]; stock_qty: number; is_active: boolean; sku: string }
  >()
  if (skus.length > 0) {
    const { data: products } = await supabase
      .from('products')
      .select('id, slug, name, price, images, stock_qty, is_active, sku')
      .in('sku', skus)
    for (const p of products ?? []) productsBySku.set(p.sku, p)
  }

  const repeatItems = (items ?? []).flatMap((i) => {
    const p = productsBySku.get(i.product_sku)
    if (!p || !p.is_active || p.stock_qty <= 0) return []
    return [
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        image: p.images?.[0] ?? null,
        qty: i.qty,
        maxQty: p.stock_qty,
      },
    ]
  })

  const { data: history } = user && order.user_id === user.id
    ? await supabase
        .from('order_status_history')
        .select('id, old_status, new_status, source, note, created_at')
        .eq('order_id', id)
        .order('created_at', { ascending: false })
    : { data: [] }

  const isGuest = !user || order.user_id === null
  const address = order.shipping_address as
    | Record<string, string>
    | null
    | undefined

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Замовлення #{order.id.slice(0, 8)}</h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Створено: {new Date(order.created_at).toLocaleDateString('uk-UA')}
      </p>

      {isGuest && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">Збережіть дані для швидшого замовлення</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">
              Створіть акаунт — ваші дані та історія замовлень збережуться.
              Наступного разу оформлення займе менше хвилини.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={`/login?tab=signup&email=${encodeURIComponent(address?.email ?? '')}`}>
                <Button>Створити акаунт</Button>
              </Link>
              <Link href="/search">
                <Button variant="outline">До каталогу</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {!isGuest && order.status === 'pending' && (
        <OrderActions
          orderId={order.id}
          shippingAddress={address as Record<string, string> | null}
          notes={order.notes}
        />
      )}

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
            {order.payment_provider?.toUpperCase() ?? '—'}
          </p>
        </div>
      </div>

      {address && (
        <div className="mb-6 rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">Доставка</h2>
          <p className="text-sm text-muted-foreground">
            {address.full_name}<br />
            {address.phone}<br />
            {address.email}<br />
            {address.delivery_method === 'pickup' ? (
              <>Самовивіз: {address.store}</>
            ) : address.delivery_method === 'nova_poshta' ? (
              <>
                Нова Пошта: {address.city}
                {address.np_branch ? `, ${address.np_branch}` : ''}
              </>
            ) : (
              <>
                {address.city}, {address.address}
                {address.post_code ? `, ${address.post_code}` : ''}
              </>
            )}
          </p>
        </div>
      )}

      <div className="mb-6 rounded-lg border p-4">
        <h2 className="mb-4 font-semibold">Товари</h2>
        <div className="space-y-3">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>
                {item.product_name} x{item.qty}
              </span>
              <span>{formatPrice(item.unit_price * item.qty)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between border-t pt-3">
          <div className="text-lg font-bold">
            <span>Всього: </span>
            <span>{formatPrice(order.total, order.currency)}</span>
          </div>
          <RepeatOrderButton items={repeatItems} />
        </div>
      </div>

      {(history ?? []).length > 0 && (
        <div className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">Історія замовлення</h2>
          <div className="divide-y text-sm">
            {(history ?? []).map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">
                    {entry.old_status ? `${statusLabels[entry.old_status] ?? entry.old_status} → ` : ''}
                    {statusLabels[entry.new_status] ?? entry.new_status}
                  </p>
                  {entry.note && (
                    <p className="text-xs text-muted-foreground">{entry.note}</p>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(entry.created_at).toLocaleString('uk-UA')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}