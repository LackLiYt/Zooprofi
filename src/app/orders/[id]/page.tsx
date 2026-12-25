import { notFound } from 'next/navigation'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashAuthToken, timingSafeEqualString } from '@/lib/telegram/tokens'
import { formatKyivDate, formatKyivDateTime, formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { OrderActions } from '@/components/order-actions'
import { RepeatOrderButton } from '@/components/repeat-order-button'
import { statusLabels, statusVariants, paymentLabels, paymentMethodLabels } from '@/lib/order-labels'

interface Props {
  params: Promise<{ id: string }>
}

export default async function OrderPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()
  const admin = createAdminClient()
  const cookieStore = await cookies()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: order } = await admin
    .from('orders')
    .select(`
      id, status, subtotal, discount_amount, total, currency, shipping_address, payment_method, payment_provider,
      payment_status, tracking_number, created_at, notes, user_id, guest_token, guest_token_hash,
      items:order_items(id, product_id, product_name, product_sku, qty, unit_price)
    `)
    .eq('id', id)
    .maybeSingle()

  const guestToken = cookieStore.get(`zooprofi_order_${id}`)?.value ?? ''

  const isOwner = Boolean(user && order && order.user_id === user.id)
  const hasValidGuestCookie = Boolean(
    order &&
      order.user_id === null &&
      guestToken &&
      ((order.guest_token_hash &&
        timingSafeEqualString(order.guest_token_hash, hashAuthToken(guestToken))) ||
        (order.guest_token && timingSafeEqualString(order.guest_token, guestToken)))
  )

  if (!order || (!isOwner && !hasValidGuestCookie)) notFound()

  const items = (order.items ?? []) as Array<{
    id: number
    product_id: number | null
    product_name: string
    product_sku: string
    qty: number
    unit_price: number
  }>

  const productIds = Array.from(
    new Set(items.map((i) => i.product_id).filter((pid): pid is number => typeof pid === 'number'))
  )
  const skus = Array.from(new Set(items.map((i) => i.product_sku).filter(Boolean)))

  type ProductLookup = {
    id: number
    slug: string
    name: string
    price: number
    compare_at_price: number | null
    images: string[] | null
    stock_qty: number
    is_active: boolean
    sku: string
  }

  const productsById = new Map<number, ProductLookup>()
  const productsBySku = new Map<string, ProductLookup>()

  if (productIds.length > 0) {
    const { data: byIdRows } = await admin
      .from('products')
      .select('id, slug, name, price, compare_at_price, images, stock_qty, is_active, sku')
      .in('id', productIds)
    for (const p of (byIdRows ?? []) as ProductLookup[]) {
      productsById.set(p.id, p)
      productsBySku.set(p.sku, p)
    }
  }
  if (skus.length > 0) {
    const missingSkus = skus.filter((s) => !productsBySku.has(s))
    if (missingSkus.length > 0) {
      const { data: bySkuRows } = await admin
        .from('products')
        .select('id, slug, name, price, compare_at_price, images, stock_qty, is_active, sku')
        .in('sku', missingSkus)
      for (const p of (bySkuRows ?? []) as ProductLookup[]) {
        productsById.set(p.id, p)
        productsBySku.set(p.sku, p)
      }
    }
  }

  const repeatItems = items.flatMap((i) => {
    const p =
      (i.product_id != null ? productsById.get(i.product_id) : undefined) ??
      productsBySku.get(i.product_sku)
    if (!p || !p.is_active || p.stock_qty <= 0) return []
    return [
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        price: Number(p.price),
        compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
        sku: p.sku,
        image: Array.isArray(p.images) ? (p.images[0] ?? null) : null,
        qty: Math.max(1, Math.min(i.qty, p.stock_qty)),
        maxQty: p.stock_qty,
      },
    ]
  })

  const { data: history } = isOwner
    ? await supabase
        .from('order_status_history')
        .select('id, old_status, new_status, source, note, created_at')
        .eq('order_id', id)
        .order('created_at', { ascending: false })
    : { data: [] }

  const isGuestOrder = order.user_id === null
  const address = order.shipping_address as Record<string, string> | null | undefined
  const discountAmount = Number(order.discount_amount ?? 0)
  const subtotal = Number(order.subtotal ?? order.total)

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Замовлення #{order.id.slice(0, 8)}</h1>
      <p className="mb-8 text-sm text-muted-foreground">
        Створено: {formatKyivDate(order.created_at)}
      </p>

      {isGuestOrder && !user && (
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
              <Button
                nativeButton={false}
                render={
                  <Link href={`/login?tab=signup&email=${encodeURIComponent(address?.email ?? '')}`} />
                }
              >
                Створити акаунт
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href="/search" />}>
                До каталогу
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isOwner && order.status === 'pending' && (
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
            {(order.payment_method && paymentMethodLabels[order.payment_method]) ??
              order.payment_provider?.toUpperCase() ??
              '—'}
          </p>
        </div>
      </div>

      {address && (
        <div className="mb-6 rounded-lg border p-4">
          <h2 className="mb-2 font-semibold">Доставка</h2>
          <p className="text-sm text-muted-foreground">
            {address.full_name}
            <br />
            {address.phone}
            <br />
            {address.email && (
              <>
                {address.email}
                <br />
              </>
            )}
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
          {order.tracking_number && (
            <p className="mt-2 border-t pt-2 text-sm">
              <span className="text-muted-foreground">ТТН:</span>{' '}
              <span className="font-mono font-medium">{order.tracking_number}</span>
            </p>
          )}
          {order.notes && (
            <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
              Примітка: {order.notes}
            </p>
          )}
        </div>
      )}

      <div className="mb-6 rounded-lg border p-4">
        <h2 className="mb-4 font-semibold">Товари</h2>
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>
                {item.product_name} × {item.qty}
              </span>
              <span>{formatPrice(Number(item.unit_price) * item.qty, order.currency)}</span>
            </div>
          ))}
        </div>

        {discountAmount > 0 && (
          <div className="mt-4 space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Сума товарів:</span>
              <span>{formatPrice(subtotal, order.currency)}</span>
            </div>
            <div className="flex justify-between text-brand-dark">
              <span>Знижка за промокодом:</span>
              <span className="font-medium">−{formatPrice(discountAmount, order.currency)}</span>
            </div>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t pt-3">
          <div className="text-lg font-bold">
            <span>Всього: </span>
            <span>{formatPrice(Number(order.total), order.currency)}</span>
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
                  {entry.note && <p className="text-xs text-muted-foreground">{entry.note}</p>}
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatKyivDateTime(entry.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
