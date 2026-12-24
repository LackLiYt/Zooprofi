import { createClient } from '@/lib/supabase/server'

type MyReview = {
  id: number
  rating: number
  comment: string | null
  pros: string | null
  cons: string | null
  is_verified_purchase: boolean
  admin_reply: string | null
  admin_reply_at: string | null
  is_edited: boolean
  created_at: string
  author_name: string | null
  product: { id: number; name: string; slug: string } | null
}

type MyReviewRow = {
  id: number
  rating: number
  comment: string | null
  pros: string | null
  cons: string | null
  is_verified_purchase: boolean
  admin_reply: string | null
  admin_reply_at: string | null
  is_edited: boolean
  created_at: string
  author_name: string | null
  product:
    | { id: number; name: string; slug: string }
    | { id: number; name: string; slug: string }[]
    | null
}

export async function getMyReviews(): Promise<MyReview[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('reviews')
    .select(
      'id, rating, comment, pros, cons, is_verified_purchase, admin_reply, admin_reply_at, is_edited, created_at, author_name, product:products(id, name, slug)'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  return ((data as MyReviewRow[] | null) ?? []).map((row) => {
    const product = Array.isArray(row.product)
      ? row.product[0] ?? null
      : (row.product as { id: number; name: string; slug: string } | null)
    return {
      id: row.id,
      rating: row.rating,
      comment: row.comment,
      pros: row.pros,
      cons: row.cons,
      is_verified_purchase: row.is_verified_purchase,
      admin_reply: row.admin_reply,
      admin_reply_at: row.admin_reply_at,
      is_edited: row.is_edited,
      created_at: row.created_at,
      author_name: row.author_name,
      product,
    }
  })
}