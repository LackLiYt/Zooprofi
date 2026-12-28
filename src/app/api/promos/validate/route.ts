import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { evaluatePromoCode } from '@/lib/promos/validation'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`promos:validate:${ip}`, 30, 5 * 60_000)) {
    return NextResponse.json(
      { error: 'Забагато спроб перевірки промокоду. Спробуйте за кілька хвилин.' },
      { status: 429 }
    )
  }

  let body: { code?: string; items?: Array<{ productId: number; qty: number }> }
  try {
    body = (await request.json()) as {
      code?: string
      items?: Array<{ productId: number; qty: number }>
    }
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  const items = (Array.isArray(body?.items) ? body.items : [])
    .filter(
      (i): i is { productId: number; qty: number } => Boolean(i) && typeof i === 'object'
    )
    .slice(0, 100)
  if (!code) {
    return NextResponse.json({ error: 'Введіть промокод.' }, { status: 400 })
  }
  if (items.length === 0) {
    return NextResponse.json({ error: 'Кошик порожній.' }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const ids = Array.from(
    new Set(items.map((i) => Number(i.productId)).filter((n) => Number.isInteger(n) && n > 0))
  )

  const { data: products } = await supabase
    .from('products')
    .select('id, price, is_active')
    .in('id', ids)
    .eq('is_active', true)

  const priceById = new Map((products ?? []).map((p) => [p.id, Number(p.price)]))
  const subtotal = items.reduce((sum, item) => {
    const price = priceById.get(Number(item.productId))
    const qty = Math.max(0, Math.floor(Number(item.qty) || 0))
    return price != null ? sum + price * qty : sum
  }, 0)

  const admin = createAdminClient()
  const result = await evaluatePromoCode(admin, {
    code,
    userId: user?.id ?? null,
    subtotal: Math.round(subtotal * 100) / 100,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json({
    ok: true,
    code: result.promo.code,
    discountType: result.promo.discount_type,
    discountValue: result.promo.discount_value,
    discountAmount: result.discountAmount,
    subtotal: Math.round(subtotal * 100) / 100,
    finalTotal: result.finalTotal,
    description: result.promo.description,
    isPersonalized: result.promo.is_personalized,
  })
}
