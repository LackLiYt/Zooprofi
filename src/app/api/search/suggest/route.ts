import { NextResponse } from 'next/server'
import { getActiveProducts } from '@/lib/queries/products'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export async function GET(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`search:suggest:${ip}`, 120, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 120)
  if (q.length < 2) {
    return NextResponse.json({ items: [] })
  }

  const { products } = await getActiveProducts({ search: q, limit: 6 })
  return NextResponse.json(
    {
      items: products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        compareAtPrice: p.compare_at_price,
        currency: p.currency,
        image: p.images?.[0] ?? null,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
