import { notFound } from 'next/navigation'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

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

  const isGuest = !user || order.user_id === null
  const address = order.shipping_address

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
          <h2 className="mb-2 font-semibold">Адреса доставки</h2>
          <p className="text-sm text-muted-foreground">
            {address.full_name}<br />
            {address.phone}<br />
            {address.email}<br />
            {address.city}, {address.address}
            {address.post_code ? `, ${address.post_code}` : ''}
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