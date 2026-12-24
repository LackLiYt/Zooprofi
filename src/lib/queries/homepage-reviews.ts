import { createPublicClient } from '@/lib/supabase/server'

export interface HomepageReviewItem {
  id: string
  author: string
  rating: number
  text: string
  source: 'google' | 'site' | 'store'
  badgeLabel: string
  isVerifiedPurchase?: boolean
  productName?: string | null
  productSlug?: string | null
}

export interface HomepageReviewsSummary {
  avgRating: number | null
  totalReviews: number
  storesCount: number
}

interface LocationRatingInput {
  city: string
  rating: number
  reviewCount: number
  googlePlaceId?: string | null
}

export function computeLocationsSummary(
  locations: LocationRatingInput[]
): HomepageReviewsSummary {
  let totalReviews = 0
  let weightedSum = 0
  for (const loc of locations) {
    const count = Number(loc.reviewCount) || 0
    const rating = Number(loc.rating) || 0
    if (count > 0 && rating > 0) {
      totalReviews += count
      weightedSum += rating * count
    }
  }
  return {
    avgRating: totalReviews > 0 ? Math.round((weightedSum / totalReviews) * 10) / 10 : null,
    totalReviews,
    storesCount: locations.length,
  }
}

async function fetchGoogleStoreReviews(
  locations: LocationRatingInput[],
  limit = 6
): Promise<HomepageReviewItem[]> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim()
  if (!apiKey) return []

  const placeLocations = locations
    .filter((l) => Boolean(l.googlePlaceId?.trim()))
    .sort((a, b) => (Number(b.reviewCount) || 0) - (Number(a.reviewCount) || 0))
    .slice(0, 3)

  const items: HomepageReviewItem[] = []
  for (const loc of placeLocations) {
    const placeId = loc.googlePlaceId!.trim()
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/place/details/json')
      url.searchParams.set('place_id', placeId)
      url.searchParams.set('fields', 'reviews')
      url.searchParams.set('language', 'uk')
      url.searchParams.set('key', apiKey)

      const res = await fetch(url.toString(), { next: { revalidate: 3600 } })
      if (!res.ok) continue
      const data = (await res.json()) as {
        status?: string
        result?: {
          reviews?: Array<{
            author_name?: string
            rating?: number
            text?: string
            time?: number
          }>
        }
      }
      if (data.status !== 'OK' || !Array.isArray(data.result?.reviews)) continue

      for (const r of data.result.reviews) {
        const text = r.text?.trim() ?? ''
        const rating = Number(r.rating) || 0
        if (rating < 4 || text.length < 20) continue
        items.push({
          id: `google-${placeId}-${r.time ?? items.length}`,
          author: r.author_name?.trim() || 'Покупець',
          rating: Math.min(5, Math.max(1, Math.round(rating))),
          text,
          source: 'google',
          badgeLabel: 'Google',
        })
        if (items.length >= limit) return items
      }
    } catch {
      // Ignore upstream errors and fall back to DB / store reviews
    }
  }

  return items
}

export async function getHomepageReviews(
  locations: LocationRatingInput[]
): Promise<{
  summary: HomepageReviewsSummary
  items: HomepageReviewItem[]
}> {
  const summary = computeLocationsSummary(locations)
  const supabase = createPublicClient()

  const [googleItems, featuredRes] = await Promise.all([
    fetchGoogleStoreReviews(locations, 6),
    supabase
      .from('reviews')
      .select(
        'id, rating, comment, author_name, is_verified_purchase, product:products(name, slug)'
      )
      .eq('is_approved', true)
      .eq('show_on_home', true)
      .order('created_at', { ascending: false })
      .limit(6),
  ])

  const siteItems: HomepageReviewItem[] = (featuredRes.data ?? [])
    .filter((r) => Boolean(r.comment && r.comment.trim().length > 0))
    .map((r) => {
      const prod = Array.isArray(r.product)
        ? (r.product[0] as { name: string; slug: string } | undefined)
        : (r.product as { name: string; slug: string } | null)
      return {
        id: `site-${r.id}`,
        author:
          r.author_name && !r.author_name.includes('@') ? r.author_name : 'Покупець',
        rating: r.rating,
        text: r.comment!.trim(),
        source: 'site',
        badgeLabel: r.is_verified_purchase ? 'Підтверджена покупка' : 'Відгук з сайту',
        isVerifiedPurchase: Boolean(r.is_verified_purchase),
        productName: prod?.name ?? null,
        productSlug: prod?.slug ?? null,
      }
    })

  // Real reviews only: curated site reviews + live Google Places API reviews
  const combined: HomepageReviewItem[] = [...siteItems, ...googleItems].slice(0, 3)

  return { summary, items: combined }
}
