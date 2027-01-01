export function isValidCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  )
}

function isRealPlaceId(placeId: string): boolean {
  // Real Google Place IDs are URL-safe tokens (e.g. ChIJ...); rejects seeds like "ChIJ...petrushevycha" and URLs.
  return /^[A-Za-z0-9_-]{10,}$/.test(placeId)
}

function isGoogleMapsUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    if (host === 'maps.app.goo.gl' || host === 'maps.google.com') return true
    if (host === 'goo.gl' && parsed.pathname.startsWith('/maps')) return true
    if ((host === 'google.com' || host === 'www.google.com') && parsed.pathname.startsWith('/maps')) {
      return true
    }
    return false
  } catch {
    return false
  }
}

export function googleMapsPlaceUrl(
  lat: number,
  lng: number,
  label?: string,
  placeId?: string | null
) {
  const cleanPlaceId = placeId?.trim() ?? ''
  if (cleanPlaceId && isGoogleMapsUrl(cleanPlaceId)) return cleanPlaceId
  if (!isValidCoords(lat, lng)) return ''
  if (cleanPlaceId && isRealPlaceId(cleanPlaceId)) {
    const query = label?.trim() || `${lat},${lng}`
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}&query_place_id=${encodeURIComponent(cleanPlaceId)}`
  }
  const query = label ? `${lat},${lng} (${label})` : `${lat},${lng}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function googleMapsDirectionsUrl(lat: number, lng: number) {
  if (!isValidCoords(lat, lng)) return ''
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

export function openStreetMapUrl(lat: number, lng: number, zoom = 16) {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}&zoom=${zoom}`
}