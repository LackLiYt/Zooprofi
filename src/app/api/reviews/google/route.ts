import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const placeId = searchParams.get('placeId')

  if (!placeId) {
    return NextResponse.json(
      { error: 'Missing placeId parameter' },
      { status: 400 }
    )
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY

  if (!apiKey) {
    return NextResponse.json(
      { error: 'GOOGLE_PLACES_API_KEY not configured. Add it to .env.local' },
      { status: 501 }
    )
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/place/details/json')
    url.searchParams.set('place_id', placeId)
    url.searchParams.set('fields', 'name,rating,reviews,user_ratings_total,formatted_address')
    url.searchParams.set('language', 'uk')
    url.searchParams.set('key', apiKey)

    const res = await fetch(url.toString())
    const data = await res.json()

    if (data.status !== 'OK') {
      return NextResponse.json(
        { error: `Google Places API error: ${data.status}`, details: data.error_message },
        { status: 502 }
      )
    }

    return NextResponse.json({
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
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
