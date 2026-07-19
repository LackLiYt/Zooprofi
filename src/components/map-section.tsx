'use client'

import { useState } from 'react'
import { locations, type Location } from '@/data/locations'
import {
  IconMapPin,
  IconPhone,
  IconClock,
  IconStar,
  IconGoogle,
} from '@/components/icons'

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <IconStar
          key={i}
          size={14}
          className={i < Math.round(rating) ? 'text-star' : 'text-gray-200'}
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
  loc: Location
  isActive: boolean
  onSelect: () => void
}) {
  const now = new Date()
  const currentHour = now.getHours() + now.getMinutes() / 60
  const openHour = Number(loc.hours.open.split(':')[0])
  const closeHour = Number(loc.hours.close.split(':')[0])
  const isOpen = currentHour >= openHour && currentHour < closeHour

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-xl border p-4 text-left transition-all ${
        isActive
          ? 'border-brand bg-brand-light/20 shadow-sm'
          : 'border-gray-200 bg-white hover:border-brand/40 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-gray-900">{loc.name}</h3>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                isOpen
                  ? 'bg-green-100 text-green-700'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              {isOpen ? 'Відчинено' : 'Зачинено'}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2 text-sm text-gray-500">
            <StarRating rating={loc.rating} />
            <span>
              {loc.rating.toFixed(1)}({loc.reviewCount})
            </span>
          </div>

          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-gray-600">
            <IconMapPin size={14} className="shrink-0 text-brand" />
            <span>{loc.addressShort}</span>
          </p>

          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600">
            <IconPhone size={14} className="shrink-0 text-brand" />
            <a
              href={`tel:${loc.phone.replace(/\s/g, '')}`}
              className="hover:text-brand"
              onClick={(e) => e.stopPropagation()}
            >
              {loc.phone}
            </a>
          </p>

          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600">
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

        <a
          href={`https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg border border-gray-200 p-2 text-gray-400 hover:border-brand hover:text-brand transition-colors"
          onClick={(e) => e.stopPropagation()}
          title="Відкрити в Google Maps"
        >
          <IconGoogle size={18} />
        </a>
      </div>
    </button>
  )
}

export function MapSection() {
  const [activeId, setActiveId] = useState<string>(locations[0].id)
  const activeLoc = locations.find((l) => l.id === activeId) ?? locations[0]

  const mapCenter = `${(locations.reduce((s, l) => s + l.lat, 0) / locations.length).toFixed(4)},${(locations.reduce((s, l) => s + l.lng, 0) / locations.length).toFixed(4)}`
  const markers = locations
    .map((l) => `marker=${l.lat},${l.lng}`)
    .join('&')

  return (
    <section className="bg-gray-50 py-12">
      <div className="mx-auto max-w-7xl px-4">
        <h2 className="mb-2 text-2xl font-bold text-gray-900 md:text-[28px]">
          Наші магазини
        </h2>
        <p className="mb-8 text-gray-500">
          4 магазини у Львові. Незабаром: Івано-Франківськ.
        </p>

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-2">
            {locations.map((loc) => (
              <LocationCard
                key={loc.id}
                loc={loc}
                isActive={loc.id === activeId}
                onSelect={() => setActiveId(loc.id)}
              />
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 shadow-sm lg:col-span-3">
            <iframe
              title="Zooprofi магазини на мапі"
              width="100%"
              height="450"
              frameBorder="0"
              scrolling="no"
              src={`https://www.openstreetmap.org/export/embed?bbox=23.96,49.81,24.06,49.87&layer=mapnik&${markers}`}
              className="block"
              allowFullScreen
            />
            <div className="border-t border-gray-200 bg-white px-4 py-2 text-center text-xs text-gray-400">
              <a
                href={`https://www.openstreetmap.org/?mlat=${mapCenter}&mlon=${mapCenter.split(',')[1]}&zoom=13&layers=M`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-brand transition-colors"
              >
                Відкрити на OpenStreetMap
              </a>
              {' · '}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeLoc.lat},${activeLoc.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-brand transition-colors"
              >
                Прокласти маршрут → {activeLoc.addressShort}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
