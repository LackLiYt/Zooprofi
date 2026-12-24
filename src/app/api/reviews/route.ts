import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rate-limit'

function deriveSafeAuthorName(
  profile: { full_name?: string | null; first_name?: string | null; last_name?: string | null } | null,
  metadataName: unknown
): string {
  const candidates = [
    [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim(),
    typeof profile?.full_name === 'string' ? profile.full_name.trim() : '',
    typeof metadataName === 'string' ? metadataName.trim() : '',
  ]
  for (const candidate of candidates) {
    if (candidate && !candidate.includes('@')) {
      return candidate.slice(0, 80)
    }
  }
  return 'Покупець'
}

function revalidateProductReviewPaths(slug?: string | null) {
  if (slug) {
    revalidatePath(`/products/${slug}`)
  } else {
    revalidatePath('/products/[slug]', 'page')
  }
  revalidatePath('/account/communications')
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const productId = Number(searchParams.get('productId'))
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: 'Invalid productId' }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ authenticated: false, myReviewId: null })
  }

  const admin = createAdminClient()
  const { data: myReview } = await admin
    .from('reviews')
    .select('id')
    .eq('product_id', productId)
    .eq('user_id', user.id)
    .maybeSingle()

  return NextResponse.json({
    authenticated: true,
    myReviewId: myReview?.id ?? null,
  })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Увійдіть в акаунт, щоб залишити відгук' }, { status: 401 })
  }

  if (!rateLimit(`reviews:create:${user.id}`, 10, 60 * 60_000)) {
    return NextResponse.json({ error: 'Забагато відгуків. Спробуйте пізніше.' }, { status: 429 })
  }

  let body: { product_id?: unknown; rating?: unknown; comment?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const productId = Number(body.product_id)
  const rating = Number(body.rating)
  const rawComment = typeof body.comment === 'string' ? body.comment.trim() : ''

  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: 'Некоректний товар' }, { status: 400 })
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'Оберіть оцінку від 1 до 5 зірок' }, { status: 400 })
  }
  if (rawComment.length > 2000) {
    return NextResponse.json({ error: 'Коментар занадто довгий (макс. 2000 символів)' }, { status: 400 })
  }

  const admin = createAdminClient()

  const [{ data: product }, { data: profile }] = await Promise.all([
    admin.from('products').select('id, slug').eq('id', productId).eq('is_active', true).maybeSingle(),
    admin.from('profiles').select('full_name, first_name, last_name').eq('id', user.id).maybeSingle(),
  ])

  if (!product) {
    return NextResponse.json({ error: 'Товар не знайдено' }, { status: 404 })
  }

  const authorName = deriveSafeAuthorName(profile, user.user_metadata?.full_name)

  const { data: inserted, error } = await admin
    .from('reviews')
    .insert({
      product_id: productId,
      user_id: user.id,
      rating,
      comment: rawComment || null,
      is_approved: true,
      author_name: authorName,
    })
    .select('id, rating, comment, is_edited, created_at, author_name')
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Ви вже залишили відгук на цей товар' }, { status: 409 })
    }
    console.error('Review insert error:', error.message)
    return NextResponse.json({ error: 'Не вдалося зберегти відгук' }, { status: 500 })
  }

  revalidateProductReviewPaths(product.slug)
  return NextResponse.json({ review: inserted }, { status: 201 })
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { id?: unknown; comment?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const reviewId = Number(body.id)
  const rawComment = typeof body.comment === 'string' ? body.comment.trim() : ''

  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return NextResponse.json({ error: 'Некоректний відгук' }, { status: 400 })
  }
  if (rawComment.length > 2000) {
    return NextResponse.json({ error: 'Коментар занадто довгий (макс. 2000 символів)' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: existing } = await admin
    .from('reviews')
    .select('id, user_id, product:products(slug)')
    .eq('id', reviewId)
    .maybeSingle()

  if (!existing || existing.user_id !== user.id) {
    return NextResponse.json({ error: 'Відгук не знайдено' }, { status: 404 })
  }

  const { data: updated, error } = await admin
    .from('reviews')
    .update({ comment: rawComment || null, is_edited: true })
    .eq('id', reviewId)
    .eq('user_id', user.id)
    .select('id, rating, comment, is_edited, created_at, author_name')
    .single()

  if (error) {
    console.error('Review update error:', error.message)
    return NextResponse.json({ error: 'Не вдалося оновити відгук' }, { status: 500 })
  }

  const slug = Array.isArray(existing.product)
    ? (existing.product[0] as { slug?: string } | undefined)?.slug
    : (existing.product as { slug?: string } | null)?.slug
  revalidateProductReviewPaths(slug)
  return NextResponse.json({ review: updated })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let reviewId = Number(new URL(request.url).searchParams.get('id'))
  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    try {
      const body = (await request.json()) as { id?: unknown }
      reviewId = Number(body.id)
    } catch {
      reviewId = NaN
    }
  }

  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return NextResponse.json({ error: 'Некоректний відгук' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: existing } = await admin
    .from('reviews')
    .select('id, user_id, product:products(slug)')
    .eq('id', reviewId)
    .maybeSingle()

  if (!existing || existing.user_id !== user.id) {
    return NextResponse.json({ error: 'Відгук не знайдено' }, { status: 404 })
  }

  const { error } = await admin
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .eq('user_id', user.id)

  if (error) {
    console.error('Review delete error:', error.message)
    return NextResponse.json({ error: 'Не вдалося видалити відгук' }, { status: 500 })
  }

  const slug = Array.isArray(existing.product)
    ? (existing.product[0] as { slug?: string } | undefined)?.slug
    : (existing.product as { slug?: string } | null)?.slug
  revalidateProductReviewPaths(slug)
  return NextResponse.json({ success: true })
}
