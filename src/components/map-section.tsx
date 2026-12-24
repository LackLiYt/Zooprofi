'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import type { StoreLocation } from '@/lib/queries/locations'
import {
  googleMapsDirectionsUrl,
  googleMapsPlaceUrl,
  isValidCoords,
  openStreetMapUrl,
} from '@/lib/maps'
import {
  IconMapPin,
  IconPhone,
  IconClock,
  IconStar,
  IconGoogle,
} from '@/components/icons'

const StoreMap = dynamic(() => import('@/components/store-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[450px] items-center justify-center bg-muted text-sm text-muted-foreground">
      Завантаження карти…
    </div>
  ),
})

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <IconStar
          key={i}
          size={14}
          className={i < Math.round(rating) ? 'text-star' : 'text-muted-foreground/40'}
        />
      ))}
    </div>
  )
}

function LocationCard({
  loc,
  isActive,
  onSelect,
}: {
  loc: StoreLocation
  isActive: boolean
  onSelect: () => void
}) {
  const now = new Date()
  const currentHour = now.getHours() + now.getMinutes() / 60
  const openHour = Number(loc.hours.open.split(':')[0])
  const closeHour = Number(loc.hours.close.split(':')[0])
  const isOpen = currentHour >= openHour && currentHour < closeHour
  const mapsUrl = googleMapsPlaceUrl(loc.lat, loc.lng, `${loc.name}, ${loc.addressShort}`)

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-xl border p-4 text-left transition-all ${
        isActive
          ? 'border-brand bg-brand-light/20 shadow-sm dark:bg-brand/10'
          : 'border-border bg-card hover:border-brand/40 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-foreground">{loc.name}</h3>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {loc.city}
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                isOpen
                  ? 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {isOpen ? 'Відчинено' : 'Зачинено'}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <StarRating rating={loc.rating} />
            <span>
              {loc.rating.toFixed(1)}({loc.reviewCount})
            </span>
          </div>

          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <IconMapPin size={14} className="shrink-0 text-brand" />
            <span>{loc.addressShort}</span>
          </p>

          {loc.phone && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <IconPhone size={14} className="shrink-0 text-brand" />
              <a
                href={`tel:${loc.phone.replace(/\s/g, '')}`}
                className="hover:text-brand"
                onClick={(e) => e.stopPropagation()}
              >
                {loc.phone}
              </a>
            </p>
          )}

          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <IconClock size={14} className="shrink-0 text-brand" />
            <span>
              {loc.hours.open}–{loc.hours.close}
            </span>
          </p>

          {loc.features.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {loc.features.map((f) => (
                <span
                  key={f}
                  className="rounded-md bg-brand-light/30 px-2 py-0.5 text-xs text-brand-dark"
                >
                  {f}
                </span>
              ))}
            </div>
          )}
        </div>

        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg border border-border p-2 text-muted-foreground hover:border-brand hover:text-brand transition-colors"
            onClick={(e) => e.stopPropagation()}
            title="Відкрити в Google Maps"
          >
            <IconGoogle size={18} />
          </a>
        )}
      </div>
    </button>
  )
}

export function MapSection({ locations }: { locations: StoreLocation[] }) {
  const [activeId, setActiveId] = useState<string>(locations[0]?.id ?? '')
  const [city, setCity] = useState<string>('all')

  const cities = ['all', ...Array.from(new Set(locations.map((l) => l.city)))]
  const visible =
    city === 'all' ? locations : locations.filter((l) => l.city === city)
  const activeLoc =
    locations.find((l) => l.id === activeId) ?? locations[0] ?? null

  function handleSelect(id: string) {
    const loc = locations.find((l) => l.id === id)
    if (loc && city !== 'all' && loc.city !== city) {
      setCity('all')
    }
    setActiveId(id)
  }

  function handleCityFilter(c: string) {
    setCity(c)
    const first = (c === 'all' ? locations : locations.filter((l) => l.city === c))[0]
    if (first) setActiveId(first.id)
  }

  if (locations.length === 0) return null

  return (
    <section id="stores" className="bg-muted/40 py-12">
      <div className="mx-auto max-w-7xl px-4">
        <h2 className="mb-2 text-2xl font-bold text-foreground md:text-[28px]">
          Наші магазини
        </h2>
        <p className="mb-6 text-muted-foreground">
          {locations.length} магазин{locations.length === 1 ? '' : 'и'} у{' '}
          {cities.length <= 2 ? locations[0].city : 'кількох містах'}
        </p>

        {cities.length > 2 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {cities.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleCityFilter(c)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  city === c
                    ? 'bg-brand text-white'
                    : 'border border-border bg-card text-muted-foreground hover:border-brand/40'
                }`}
              >
                {c === 'all' ? 'Всі міста' : c}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="order-2 space-y-3 lg:order-1 lg:col-span-2">
            {visible.map((loc) => (
              <LocationCard
                key={loc.id}
                loc={loc}
                isActive={loc.id === activeId}
                onSelect={() => handleSelect(loc.id)}
              />
            ))}
          </div>

          <div className="order-1 overflow-hidden rounded-xl border border-border shadow-sm lg:order-2 lg:col-span-3">
            <StoreMap locations={visible} activeId={activeId} onSelect={handleSelect} />
            {activeLoc && isValidCoords(activeLoc.lat, activeLoc.lng) && (
              <div className="flex flex-col items-center gap-1 border-t border-border bg-card px-4 py-2 text-center text-xs text-muted-foreground sm:flex-row sm:justify-center sm:gap-3">
                <a
                  href={openStreetMapUrl(activeLoc.lat, activeLoc.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand transition-colors"
                >
                  Відкрити на OpenStreetMap
                </a>
                <span className="hidden text-muted-foreground/60 sm:inline">·</span>
                <a
                  href={googleMapsPlaceUrl(activeLoc.lat, activeLoc.lng, `${activeLoc.name}, ${activeLoc.addressShort}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand transition-colors"
                >
                  Відкрити в Google Maps
                </a>
                <span className="hidden text-muted-foreground/60 sm:inline">·</span>
                <a
                  href={googleMapsDirectionsUrl(activeLoc.lat, activeLoc.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand transition-colors"
                >
                  Прокласти маршрут → {activeLoc.addressShort}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}