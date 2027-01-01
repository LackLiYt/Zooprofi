'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { StoreLocation } from '@/lib/queries/locations'
import { ukPlural } from '@/lib/format'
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
    <div className="flex h-full items-center justify-center bg-muted text-sm text-muted-foreground">
      Завантаження карти…
    </div>
  ),
})

function parseClockMinutes(clock: string): number {
  const [hStr, mStr] = clock.split(':')
  const h = Number(hStr) || 0
  const m = Number(mStr) || 0
  return h * 60 + m
}

function getKyivMinutesNow(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return h * 60 + m
}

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
  kyivMinutes,
  onSelect,
}: {
  loc: StoreLocation
  isActive: boolean
  kyivMinutes: number | null
  onSelect: () => void
}) {
  const isOpen =
    kyivMinutes !== null
      ? kyivMinutes >= parseClockMinutes(loc.hours.open) &&
        kyivMinutes < parseClockMinutes(loc.hours.close)
      : null
  const mapsUrl = googleMapsPlaceUrl(
    loc.lat,
    loc.lng,
    `${loc.name}, ${loc.addressShort}`,
    loc.googlePlaceId
  )

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      className={`w-full cursor-pointer rounded-xl border p-4 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand ${
        isActive
          ? 'border-brand bg-brand-light/20 shadow-sm'
          : 'border-border bg-card hover:border-brand/40 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-foreground">{loc.name}</h3>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {loc.city}
            </span>
            {isOpen !== null && (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                  isOpen
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {isOpen ? 'Відчинено' : 'Зачинено'}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <StarRating rating={loc.rating} />
            <span>
              {loc.rating.toFixed(1)} ({loc.reviewCount})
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
                className="inline-flex min-h-6 items-center hover:text-amber-800"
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
                  className="rounded-md bg-brand-light/40 px-2 py-0.5 text-xs font-medium text-amber-900"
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
            aria-label={`Відкрити ${loc.name} в Google Maps`}
          >
            <IconGoogle size={18} />
          </a>
        )}
      </div>
    </div>
  )
}

export function MapSection({ locations }: { locations: StoreLocation[] }) {
  const [activeId, setActiveId] = useState<string>(locations[0]?.id ?? '')
  const [city, setCity] = useState<string>('all')
  const [kyivMinutes, setKyivMinutes] = useState<number | null>(null)
  const [mapVisible, setMapVisible] = useState(false)
  const mapWrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const update = () => setKyivMinutes(getKyivMinutesNow())
    const init = window.setTimeout(update, 0)
    const timer = window.setInterval(update, 60_000)
    return () => {
      window.clearTimeout(init)
      window.clearInterval(timer)
    }
  }, [])

  // Defer loading pigeon-maps JS and ArcGIS tiles until the user scrolls near the map section.
  useEffect(() => {
    if (mapVisible) return
    const el = mapWrapRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      const t = window.setTimeout(() => setMapVisible(true), 0)
      return () => window.clearTimeout(t)
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMapVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: '300px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [mapVisible])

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

  const storeWord = ukPlural(locations.length, ['магазин', 'магазини', 'магазинів'])

  return (
    <section id="stores" className="scroll-mt-4 bg-muted/40 py-10 md:py-14">
      <div className="mx-auto max-w-7xl px-4">
        <h2 className="mb-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Наші магазини
        </h2>
        <p className="mb-6 text-muted-foreground">
          {locations.length} {storeWord} —{' '}
          {cities.length <= 2 ? `м. ${locations[0].city}` : 'у кількох містах України'}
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
                    ? 'bg-brand text-text-on-brand'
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
                kyivMinutes={kyivMinutes}
                onSelect={() => handleSelect(loc.id)}
              />
            ))}
          </div>

          <div className="order-1 lg:order-2 lg:col-span-3">
            <div
              ref={mapWrapRef}
              className="flex h-[clamp(240px,62svh,520px)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:sticky lg:top-4 lg:h-[clamp(320px,calc(100svh_-_2rem),820px)]"
            >
              <div className="relative min-h-0 flex-1">
                {mapVisible ? (
                  <StoreMap locations={visible} activeId={activeId} onSelect={handleSelect} />
                ) : (
                  <div className="flex h-full items-center justify-center bg-gray-100 text-sm text-gray-400">
                    Завантаження карти…
                  </div>
                )}
              </div>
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
                    href={googleMapsPlaceUrl(
                      activeLoc.lat,
                      activeLoc.lng,
                      `${activeLoc.name}, ${activeLoc.addressShort}`,
                      activeLoc.googlePlaceId
                    )}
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
      </div>
    </section>
  )
}
