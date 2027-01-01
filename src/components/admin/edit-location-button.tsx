'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { updateLocation, type AdminLocationRow } from '@/lib/admin/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function EditLocationButton({ location }: { location: AdminLocationRow }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const get = (key: string) => String(formData.get(key) ?? '').trim()
    setError(null)

    startTransition(async () => {
      try {
        await updateLocation(location.id, {
          name: get('name'),
          city: get('city'),
          phone: get('phone'),
          address: get('address'),
          address_short: get('addressShort'),
          lat: parseFloat(get('lat')),
          lng: parseFloat(get('lng')),
          hours_open: get('hoursOpen') || '09:00',
          hours_close: get('hoursClose') || '18:00',
          features: get('features')
            .split(',')
            .map((f) => f.trim())
            .filter(Boolean),
          rating: parseFloat(get('rating') || '0') || 0,
          review_count: parseInt(get('reviewCount') || '0', 10) || 0,
          google_place_id: get('googlePlaceId') || null,
          sort_order: parseInt(get('sortOrder') || '0', 10) || 0,
          is_active: formData.get('isActive') === 'on',
        })
        setOpen(false)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Помилка збереження')
      }
    })
  }

  const idPrefix = `edit-loc-${location.id}`

  return (
    <>
      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        Редагувати
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onClick={() => !pending && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${idPrefix}-title`}
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl bg-card p-5 shadow-lg ring-1 ring-foreground/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id={`${idPrefix}-title`} className="mb-4 text-lg font-semibold">
              Редагувати магазин
            </h2>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-name`}>Назва</Label>
                <Input id={`${idPrefix}-name`} name="name" defaultValue={location.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-city`}>Місто</Label>
                <Input id={`${idPrefix}-city`} name="city" defaultValue={location.city} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-phone`}>Телефон</Label>
                <Input id={`${idPrefix}-phone`} name="phone" defaultValue={location.phone} />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-sort`}>Порядок</Label>
                <Input
                  id={`${idPrefix}-sort`}
                  name="sortOrder"
                  type="number"
                  defaultValue={location.sort_order}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-address`}>Повна адреса</Label>
                <Input
                  id={`${idPrefix}-address`}
                  name="address"
                  defaultValue={location.address}
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-address-short`}>Коротка адреса</Label>
                <Input
                  id={`${idPrefix}-address-short`}
                  name="addressShort"
                  defaultValue={location.address_short}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-lat`}>Широта (lat)</Label>
                <Input
                  id={`${idPrefix}-lat`}
                  name="lat"
                  type="number"
                  step="any"
                  defaultValue={location.lat}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-lng`}>Довгота (lng)</Label>
                <Input
                  id={`${idPrefix}-lng`}
                  name="lng"
                  type="number"
                  step="any"
                  defaultValue={location.lng}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-open`}>Години (відкриття)</Label>
                <Input
                  id={`${idPrefix}-open`}
                  name="hoursOpen"
                  type="time"
                  defaultValue={location.hours_open}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-close`}>Години (закриття)</Label>
                <Input
                  id={`${idPrefix}-close`}
                  name="hoursClose"
                  type="time"
                  defaultValue={location.hours_close}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-rating`}>Рейтинг (0–5)</Label>
                <Input
                  id={`${idPrefix}-rating`}
                  name="rating"
                  type="number"
                  min={0}
                  max={5}
                  step="0.1"
                  defaultValue={location.rating}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-reviews`}>Кількість відгуків</Label>
                <Input
                  id={`${idPrefix}-reviews`}
                  name="reviewCount"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={location.review_count}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-place-id`}>Google Place ID або посилання Google Maps</Label>
                <Input
                  id={`${idPrefix}-place-id`}
                  name="googlePlaceId"
                  defaultValue={location.google_place_id ?? ''}
                  placeholder="ChIJ... або https://maps.app.goo.gl/..."
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${idPrefix}-features`}>Переваги (через кому)</Label>
                <Input
                  id={`${idPrefix}-features`}
                  name="features"
                  defaultValue={(location.features ?? []).join(', ')}
                />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  name="isActive"
                  defaultChecked={location.is_active}
                  className="size-4 accent-brand"
                />
                Активний (показувати на сайті та в самовивозі)
              </label>

              {error && <p className="text-sm text-destructive sm:col-span-2">{error}</p>}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                >
                  Скасувати
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? 'Збереження...' : 'Зберегти'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
