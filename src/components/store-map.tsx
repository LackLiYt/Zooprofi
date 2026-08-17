'use client'

import { useEffect, useRef, useState } from 'react'
import { Map, Marker } from 'pigeon-maps'
import type { StoreLocation } from '@/lib/queries/locations'

const CARTODB_SUBDOMAINS = ['a', 'b', 'c', 'd']

function cartoLightProvider(x: number, y: number, z: number, dpr?: number) {
  const sub = CARTODB_SUBDOMAINS[(x + y) % CARTODB_SUBDOMAINS.length]
  const retina = dpr && dpr >= 2 ? '@2x' : ''
  return `https://${sub}.basemaps.cartocdn.com/light_all/${z}/${x}/${y}${retina}.png`
}

function StorePin({ active }: { active: boolean }) {
  return (
    <button
      type="button"
      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-md transition-transform ${
        active
          ? 'scale-110 border-white bg-brand text-white'
          : 'border-white bg-white text-brand/70 hover:scale-110'
      }`}
      style={{
        transformOrigin: 'center bottom',
        boxShadow: active ? '0 2px 10px rgba(244, 138, 35, 0.45)' : '0 2px 6px rgba(0,0,0,0.2)',
      }}
      aria-label="Магазин"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    </button>
  )
}

const DEFAULT_CENTER: [number, number] = [49.8383, 24.0298]

export default function StoreMap({
  locations,
  activeId,
  onSelect,
}: {
  locations: StoreLocation[]
  activeId: string
  onSelect: (id: string) => void
}) {
  const [center, setCenter] = useState<[number, number]>(
    locations[0] ? [locations[0].lat, locations[0].lng] : DEFAULT_CENTER
  )
  const [zoom, setZoom] = useState(13)

  const locationsRef = useRef(locations)
  useEffect(() => {
    locationsRef.current = locations
  }, [locations])

  useEffect(() => {
    const loc = locationsRef.current.find((l) => l.id === activeId)
    if (!loc) return
    setCenter([loc.lat, loc.lng])
    setZoom(16)
  }, [activeId])

  return (
    <Map
      height={450}
      provider={cartoLightProvider}
      center={center}
      zoom={zoom}
      onBoundsChanged={({ center: c, zoom: z }) => {
        setCenter(c)
        setZoom(z)
      }}
    >
      {locations.map((loc) => (
        <Marker
          key={loc.id}
          anchor={[loc.lat, loc.lng]}
          offset={[0, -16]}
          onClick={() => onSelect(loc.id)}
        >
          <StorePin active={loc.id === activeId} />
        </Marker>
      ))}
    </Map>
  )
}