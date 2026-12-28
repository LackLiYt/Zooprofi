import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

function normalizeIds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  return Array.from(
    new Set(
      raw
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).slice(0, 200)
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ authenticated: false, ids: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const { data } = await supabase
    .from('wishlist_items')
    .select('product_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  return NextResponse.json(
    {
      authenticated: true,
      ids: (data ?? []).map((r) => Number(r.product_id)),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`sync-wishlist:${user.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  let body: { ids?: unknown; mode?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const incomingIds = normalizeIds(body.ids)
  const mode = body.mode === 'merge' ? 'merge' : 'replace'

  let validIds: number[] = []
  if (incomingIds.length > 0) {
    const { data: activeProducts } = await supabase
      .from('products')
      .select('id')
      .eq('is_active', true)
      .in('id', incomingIds)
    validIds = (activeProducts ?? []).map((p) => Number(p.id))
  }

  if (mode === 'replace') {
    if (validIds.length === 0) {
      await supabase.from('wishlist_items').delete().eq('user_id', user.id)
      return NextResponse.json({ ids: [] })
    }
    const { data: current } = await supabase
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', user.id)
    const currentIds = (current ?? []).map((r) => Number(r.product_id))
    const validSet = new Set(validIds)
    const toRemove = currentIds.filter((id) => !validSet.has(id))
    if (toRemove.length > 0) {
      await supabase
        .from('wishlist_items')
        .delete()
        .eq('user_id', user.id)
        .in('product_id', toRemove)
    }
  }

  if (validIds.length > 0) {
    await supabase.from('wishlist_items').upsert(
      validIds.map((product_id) => ({ user_id: user.id, product_id })),
      { onConflict: 'user_id,product_id', ignoreDuplicates: true }
    )
  }

  const { data: updated } = await supabase
    .from('wishlist_items')
    .select('product_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  return NextResponse.json({
    ids: (updated ?? []).map((r) => Number(r.product_id)),
  })
}
