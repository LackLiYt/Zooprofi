import { NextResponse } from 'next/server'
import { createPublicClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('ids') ?? ''
  const ids = raw
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v) && v > 0)
    .slice(0, 200)
  if (ids.length === 0) return NextResponse.json({ products: [] })

  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from('products')
    .select('id, sku, name, slug, price, compare_at_price, currency, stock_qty, images, is_active, brand:brands(name)')
    .in('id', ids)
    .eq('is_active', true)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = (data ?? []).map((p) => ({ ...p, images: Array.isArray(p.images) ? p.images : [], avg_rating: null as number | null }))
  if (rows.length > 0) {
    const { data: ratings } = await supabase
      .from('reviews')
      .select('product_id, rating')
      .eq('is_approved', true)
      .in('product_id', rows.map((r) => r.id))
    const sums = new Map<number, { sum: number; n: number }>()
    for (const r of ratings ?? []) {
      const acc = sums.get(r.product_id as number) ?? { sum: 0, n: 0 }
      acc.sum += r.rating as number
      acc.n += 1
      sums.set(r.product_id as number, acc)
    }
    for (const p of rows) {
      const acc = sums.get(p.id as number)
      p.avg_rating = acc && acc.n > 0 ? acc.sum / acc.n : null
    }
  }
  return NextResponse.json({ products: rows })
}
