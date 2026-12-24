import { NextResponse } from 'next/server'
import { createPublicClient } from '@/lib/supabase/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

export async function GET(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`google-reviews:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const { searchParams } = new URL(request.url)
  const placeId = searchParams.get('placeId')?.trim()

  if (!placeId) {
    return NextResponse.json({ error: 'Missing placeId parameter' }, { status: 400 })
  }

  // Restrict to known active Zooprofi store Google Place IDs to prevent proxy/billing abuse
  const supabase = createPublicClient()
  const { data: allowed } = await supabase
    .from('locations')
    .select('id')
    .eq('is_active', true)
    .eq('google_place_id', placeId)
    .maybeSingle()

  if (!allowed) {
    return NextResponse.json({ error: 'Unknown store placeId' }, { status: 403 })
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: 'Reviews service not configured' }, { status: 503 })
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/place/details/json')
    url.searchParams.set('place_id', placeId)
    url.searchParams.set('fields', 'name,rating,reviews,user_ratings_total,formatted_address')
    url.searchParams.set('language', 'uk')
    url.searchParams.set('key', apiKey)

    const res = await fetch(url.toString(), { next: { revalidate: 3600 } })
    if (!res.ok) {
      return NextResponse.json({ error: 'Upstream reviews error' }, { status: 502 })
    }
    const data = await res.json()

    if (data.status !== 'OK') {
      console.error('Google Places API error:', data.status, data.error_message)
      return NextResponse.json({ error: 'Upstream reviews unavailable' }, { status: 502 })
    }

    return NextResponse.json(
      {
        name: data.result.name,
        address: data.result.formatted_address,
        rating: data.result.rating,
        totalRatings: data.result.user_ratings_total,
        reviews: (data.result.reviews ?? []).map(
          (r: {
            author_name: string
            rating: number
            text: string
            relative_time_description: string
            profile_photo_url: string
          }) => ({
            author: r.author_name,
            rating: r.rating,
            text: r.text,
            time: r.relative_time_description,
            avatar: r.profile_photo_url,
          })
        ),
      },
      {
        headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' },
      }
    )
  } catch (err) {
    console.error('Google reviews fetch error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
