import { getAdminLocations, createLocation } from '@/lib/admin/actions'
import { DeleteLocationButton } from '@/components/admin/delete-location-button'
import { EditLocationButton } from '@/components/admin/edit-location-button'
import { googleMapsPlaceUrl, isValidCoords } from '@/lib/maps'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export default async function AdminLocationsPage() {
  const locations = await getAdminLocations()

  async function handleCreate(formData: FormData) {
    'use server'
    const get = (key: string) => String(formData.get(key) ?? '').trim()
    const parseNum = (key: string) => {
      const n = parseFloat(String(formData.get(key)))
      return Number.isFinite(n) ? n : 0
    }
    const lat = parseNum('lat')
    const lng = parseNum('lng')
    if (!isValidCoords(lat, lng)) {
      throw new Error('Невірні координати: широта −90…90, довгота −180…180, не 0,0')
    }

    const name = get('name')
    const city = get('city')
    const address = get('address')
    const addressShort = get('addressShort')
    if (!name || !city || !address || !addressShort) {
      throw new Error('Заповніть назву, місто та адресу магазину')
    }

    await createLocation({
      name,
      city,
      address,
      address_short: addressShort,
      phone: get('phone'),
      lat,
      lng,
      hours_open: get('hoursOpen') || '09:00',
      hours_close: get('hoursClose') || '18:00',
      features: get('features')
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean),
      rating: Math.min(5, Math.max(0, Math.round((parseFloat(get('rating') || '0') || 0) * 10) / 10)),
      review_count: Math.max(0, parseInt(get('reviewCount') || '0', 10) || 0),
      google_place_id: get('googlePlaceId') || null,
      sort_order: parseInt(get('sortOrder') || '0', 10) || 0,
    })
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Магазини</h1>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Додати магазин</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={handleCreate} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="loc-name">Назва</Label>
              <Input id="loc-name" name="name" placeholder="Zooprofi" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-city">Місто</Label>
              <Input id="loc-city" name="city" placeholder="Львів" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-phone">Телефон</Label>
              <Input id="loc-phone" name="phone" placeholder="+38 (050) 720 22 32" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-address">Повна адреса</Label>
              <Input id="loc-address" name="address" placeholder="вулиця …, місто" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-address-short">Коротка адреса</Label>
              <Input id="loc-address-short" name="addressShort" placeholder="вул. …, 1" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-sort">Порядок</Label>
              <Input id="loc-sort" name="sortOrder" type="number" defaultValue={0} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-lat">Широта (lat)</Label>
              <Input
                id="loc-lat"
                name="lat"
                type="number"
                step="any"
                placeholder="49.8383"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-lng">Довгота (lng)</Label>
              <Input
                id="loc-lng"
                name="lng"
                type="number"
                step="any"
                placeholder="24.0298"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-hours-open">Години (відкриття)</Label>
              <Input id="loc-hours-open" name="hoursOpen" type="time" defaultValue="09:00" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-hours-close">Години (закриття)</Label>
              <Input id="loc-hours-close" name="hoursClose" type="time" defaultValue="18:00" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-rating">Рейтинг (0–5)</Label>
              <Input
                id="loc-rating"
                name="rating"
                type="number"
                min={0}
                max={5}
                step="0.1"
                defaultValue={0}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-reviews">Кількість відгуків</Label>
              <Input
                id="loc-reviews"
                name="reviewCount"
                type="number"
                min={0}
                step={1}
                defaultValue={0}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loc-place-id">Google Place ID або посилання Google Maps</Label>
              <Input
                id="loc-place-id"
                name="googlePlaceId"
                placeholder="ChIJ... або https://maps.app.goo.gl/..."
              />
            </div>
            <div className="space-y-2 md:col-span-2 lg:col-span-3">
              <Label htmlFor="loc-features">Переваги (через кому)</Label>
              <Input
                id="loc-features"
                name="features"
                placeholder="Покупки в магазині, Можна забрати в магазині"
              />
            </div>
            <div className="flex items-end md:col-span-2 lg:col-span-3">
              <Button type="submit">Додати магазин</Button>
            </div>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Підказка: у Google Maps клікніть правою кнопкою по точці магазину — у спливаючому
            вікні буде широта і довгота.
          </p>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Назва</TableHead>
            <TableHead>Місто</TableHead>
            <TableHead>Адреса</TableHead>
            <TableHead>Рейтинг</TableHead>
            <TableHead>Координати</TableHead>
            <TableHead>Порядок</TableHead>
            <TableHead>Google Maps</TableHead>
            <TableHead>Дії</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {locations.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="text-center text-muted-foreground">
                Магазинів поки немає
              </TableCell>
            </TableRow>
          )}
          {locations.map((l) => (
            <TableRow key={l.id}>
              <TableCell>
                {l.name}
                {!l.is_active && <Badge variant="secondary" className="ml-2">вимкнено</Badge>}
              </TableCell>
              <TableCell>{l.city}</TableCell>
              <TableCell>{l.address_short}</TableCell>
              <TableCell className="tabular-nums whitespace-nowrap">
                {Number(l.rating).toFixed(1)} ({l.review_count})
              </TableCell>
              <TableCell className="font-mono text-xs">{l.lat}, {l.lng}</TableCell>
              <TableCell className="text-right">{l.sort_order}</TableCell>
              <TableCell>
                <a
                  href={googleMapsPlaceUrl(
                    l.lat,
                    l.lng,
                    `${l.name}, ${l.address_short}`,
                    l.google_place_id
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Відкрити
                </a>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <EditLocationButton location={l} />
                  <DeleteLocationButton id={l.id} name={`${l.name} (${l.address_short})`} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}