export function isValidCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  )
}

export function googleMapsPlaceUrl(lat: number, lng: number, label?: string) {
  if (!isValidCoords(lat, lng)) return ''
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