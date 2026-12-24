import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Увійдіть, щоб оцінити відгук' }, { status: 401 })
  }

  if (!rateLimit(`reviews:vote:${user.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const { id } = await context.params
  const reviewId = Number(id)
  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return NextResponse.json({ error: 'Invalid review id' }, { status: 400 })
  }

  // Service-role client bypasses RLS, so approved check must be explicit (old 42501 fallback no longer fires).
  const { data: review } = await supabase
    .from('reviews')
    .select('id')
    .eq('id', reviewId)
    .eq('is_approved', true)
    .maybeSingle()
  if (!review) {
    return NextResponse.json({ error: 'Відгук недоступний' }, { status: 404 })
  }

  const { data: existing } = await supabase
    .from('review_votes')
    .select('review_id')
    .eq('review_id', reviewId)
    .eq('user_id', user.id)
    .maybeSingle()

  let voted = false
  if (existing) {
    const { error } = await supabase
      .from('review_votes')
      .delete()
      .eq('review_id', reviewId)
      .eq('user_id', user.id)
    if (error) {
      return NextResponse.json({ error: 'Не вдалося оновити голос' }, { status: 500 })
    }
    voted = false
  } else {
    const { error } = await supabase
      .from('review_votes')
      .insert({ review_id: reviewId, user_id: user.id })
    if (error) {
      if (error.code === '42501') {
        return NextResponse.json({ error: 'Відгук недоступний' }, { status: 404 })
      }
      return NextResponse.json({ error: 'Не вдалося зберегти голос' }, { status: 500 })
    }
    voted = true
  }

  const { count } = await supabase
    .from('review_votes')
    .select('*', { count: 'exact', head: true })
    .eq('review_id', reviewId)

  return NextResponse.json({ voted, count: count ?? 0 })
}
