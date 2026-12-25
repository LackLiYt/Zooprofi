import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/server'

export interface StoreLocation {
  id: string
  name: string
  city: string
  address: string
  addressShort: string
  phone: string
  lat: number
  lng: number
  rating: number
  reviewCount: number
  googlePlaceId?: string | null
  hours: { open: string; close: string }
  features: string[]
}

interface LocationRow {
  id: string
  name: string
  city: string
  address: string
  address_short: string
  phone: string
  lat: number
  lng: number
  rating: number
  review_count: number
  google_place_id: string | null
  hours_open: string
  hours_close: string
  features: string[]
}

const getLocationsCached = unstable_cache(
  async (): Promise<StoreLocation[]> => {
    const supabase = createPublicClient()

    const { data } = await supabase
      .from('locations')
      .select(
        'id, name, city, address, address_short, phone, lat, lng, rating, review_count, google_place_id, hours_open, hours_close, features'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .returns<LocationRow[]>()

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      city: row.city,
      address: row.address,
      addressShort: row.address_short,
      phone: row.phone,
      lat: row.lat,
      lng: row.lng,
      rating: row.rating,
      reviewCount: row.review_count,
      googlePlaceId: row.google_place_id,
      hours: { open: row.hours_open, close: row.hours_close },
      features: row.features ?? [],
    }))
  },
  ['active-locations'],
  { revalidate: 300, tags: ['locations'] }
)

export async function getLocations(): Promise<StoreLocation[]> {
  return getLocationsCached()
}