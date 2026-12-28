import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

export async function POST(request: Request) {
  let body: { productId?: unknown }
  try {
    body = await request.json()
  } catch {
    return new NextResponse(null, { status: 400 })
  }

  const productId = Number(body?.productId)
  if (!Number.isInteger(productId) || productId <= 0) {
    return new NextResponse(null, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new NextResponse(null, { status: 204 })
  }

  if (!rateLimit(`product-views:${user.id}`, 120, 60_000)) {
    return new NextResponse(null, { status: 429 })
  }

  const { error } = await supabase.from('product_views').upsert(
    {
      user_id: user.id,
      product_id: productId,
      viewed_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,product_id' }
  )

  if (error) {
    console.error('product_views upsert error:', error.message)
  }

  return new NextResponse(null, { status: 204 })
}
