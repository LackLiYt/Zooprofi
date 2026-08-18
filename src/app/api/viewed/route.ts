import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const { productId } = await request.json()

  if (typeof productId !== 'number') {
    return new NextResponse(null, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new NextResponse(null, { status: 204 })
  }

  await supabase
    .from('product_views')
    .upsert(
      {
        user_id: user.id,
        product_id: productId,
        viewed_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,product_id' }
    )

  return new NextResponse(null, { status: 204 })
}