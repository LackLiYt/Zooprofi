import Image from 'next/image'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { updateProduct, createProduct, getProductPriceHistory } from '@/lib/admin/actions'
import { attachProductImage } from '@/lib/admin/product-image-actions'
import { formatKyivDateTime, formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DeleteProductButton } from '@/components/admin/delete-product-button'
import { PetCategoryFields } from '@/components/admin/pet-category-fields'
import { getPetByType, petFallbackSlug } from '@/lib/pet-categories'
import Link from 'next/link'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ image?: string }>
}

interface ProductEdit {
  sku: string | null
  name: string | null
  slug: string | null
  description: string | null
  price: number | null
  compare_at_price: number | null
  stock_qty: number | null
  category_id: number | null
  brand_id: number | null
  attributes: Record<string, unknown> | null
  is_active: boolean
  images: string[] | null
}

export default async function AdminProductEditPage({ params, searchParams }: Props) {
  const { id } = await params
  const { image: imageResult } = await searchParams
  const isNew = id === 'new'

  const supabase = await createClient()
  const [{ data: categoriesData }, { data: brandsData }] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug, pet_type, is_active')
      .order('name', { ascending: true }),
    supabase
      .from('brands')
      .select('id, name, slug, is_active')
      .order('name', { ascending: true }),
  ])

  const categories = (categoriesData ?? []).map((c) => ({
    ...c,
    name: c.is_active ? c.name : `${c.name} (вимкнено)`,
  }))
  const brands = brandsData ?? []

  let product: ProductEdit | null = null
  let priceHistory: Awaited<ReturnType<typeof getProductPriceHistory>> = []
  if (!isNew) {
    const numId = Number(id)
    if (!Number.isInteger(numId) || numId <= 0) notFound()
    const [{ data }, historyRows] = await Promise.all([
      supabase
        .from('products')
        .select(
          'sku, name, slug, description, price, compare_at_price, stock_qty, category_id, brand_id, attributes, is_active, images'
        )
        .eq('id', numId)
        .single(),
      getProductPriceHistory(numId, 20),
    ])
    if (!data) notFound()
    product = data as unknown as ProductEdit
    priceHistory = historyRows
  }

  async function handleSubmit(formData: FormData) {
    'use server'

    const srv = await createClient()
    const raw = Object.fromEntries(formData)
    const petType = typeof raw.pet_type === 'string' ? raw.pet_type : ''
    const selectedCategoryId = Number(raw.category_id) || null
    const { data: availableCategories } = await srv
      .from('categories')
      .select('id, slug, pet_type')

    let selectedCategory = (availableCategories ?? []).find((c) => c.id === selectedCategoryId)
    if (petType) {
      if (!getPetByType(petType)) throw new Error('Невідомий тип тварини.')
      if (!selectedCategory) {
        selectedCategory = (availableCategories ?? []).find(
          (c) => c.slug === petFallbackSlug(petType)
        )
      }
      if (!selectedCategory || selectedCategory.pet_type !== petType) {
        throw new Error('Оберіть категорію для відповідного типу тварини.')
      }
    } else if (raw.is_active === 'on') {
      throw new Error('Для активного товару оберіть тип тварини.')
    } else if (getPetByType(selectedCategory?.pet_type)) {
      throw new Error('Категорія має відповідати типу тварини.')
    }

    const sku = String(raw.sku ?? '').trim()
    const name = String(raw.name ?? '').trim()
    const slug = String(raw.slug ?? '').trim()
    const price = Number(raw.price)
    const rawCompare = String(raw.compare_at_price ?? '').trim()
    const compareAtPrice = rawCompare ? Number(rawCompare) : null
    const stockQty = Number(raw.stock_qty)

    if (!sku || !name || !slug) {
      throw new Error('SKU, назва та slug обов’язкові.')
    }
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Ціна має бути коректним числом більше 0.')
    }
    if (compareAtPrice !== null && (!Number.isFinite(compareAtPrice) || compareAtPrice < 0)) {
      throw new Error('Стара ціна має бути коректним числом.')
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      throw new Error('Кількість на складі має бути цілим невід’ємним числом.')
    }

    const rawAttrs = String(raw.attributes ?? '').trim()
    let parsedAttrs: Record<string, unknown> | null = null
    if (rawAttrs) {
      let decoded: unknown
      try {
        decoded = JSON.parse(rawAttrs)
      } catch {
        throw new Error('Атрибути мають бути валідним JSON-об’єктом (напр. {"weight": "1.5kg"}).')
      }
      if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
        throw new Error('Атрибути мають бути JSON-об’єктом (не масивом чи примітивом).')
      }
      parsedAttrs = decoded as Record<string, unknown>
    }

    const data: Record<string, unknown> = {
      sku,
      name,
      slug,
      description: String(raw.description ?? '').trim() || null,
      category_id: selectedCategory?.id ?? null,
      brand_id: Number(raw.brand_id) || null,
      price,
      compare_at_price: compareAtPrice,
      stock_qty: stockQty,
      is_active: raw.is_active === 'on',
      source: 'manual',
      attributes: parsedAttrs,
    }

    if (isNew) {
      const newId = await createProduct(data)
      try {
        await attachProductImage(newId)
      } catch (err) {
        console.error('Auto product image lookup failed:', err)
      }
      redirect(`/admin/products/${newId}`)
    } else {
      await updateProduct(Number(id), data)
      redirect(`/admin/products/${id}`)
    }
  }

  async function handleFindImage() {
    'use server'
    let found = false
    try {
      found = Boolean(await attachProductImage(Number(id)))
    } catch (err) {
      console.error('Product image lookup failed:', err)
    }
    redirect(`/admin/products/${id}${found ? '' : '?image=notfound'}`)
  }

  const images = (product?.images ?? []).filter((src) => typeof src === 'string' && src.trim())

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">
        {isNew ? 'Новий товар' : `Редагувати: ${product?.name}`}
      </h1>

      <form action={handleSubmit} className="max-w-2xl space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="sku" className="text-sm font-medium">SKU</label>
            <Input id="sku" name="sku" defaultValue={product?.sku ?? ''} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="name" className="text-sm font-medium">Назва</label>
            <Input id="name" name="name" defaultValue={product?.name ?? ''} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="slug" className="text-sm font-medium">Slug</label>
            <Input id="slug" name="slug" defaultValue={product?.slug ?? ''} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="price" className="text-sm font-medium">Ціна (грн)</label>
            <Input
              id="price"
              name="price"
              type="number"
              min="0.01"
              step="0.01"
              defaultValue={product?.price ?? ''}
              required
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="compare_at_price" className="text-sm font-medium">Стара ціна</label>
            <Input
              id="compare_at_price"
              name="compare_at_price"
              type="number"
              min="0"
              step="0.01"
              defaultValue={product?.compare_at_price ?? ''}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="stock_qty" className="text-sm font-medium">Кількість</label>
            <Input
              id="stock_qty"
              name="stock_qty"
              type="number"
              min="0"
              step="1"
              defaultValue={product?.stock_qty ?? ''}
              required
            />
          </div>
          <PetCategoryFields categories={categories} initialCategoryId={product?.category_id} />
          <div className="space-y-2">
            <label htmlFor="brand_id" className="text-sm font-medium">Бренд</label>
            <select
              id="brand_id"
              name="brand_id"
              defaultValue={product?.brand_id ?? ''}
              className="select-control flex h-9 w-full pl-3 py-1 text-sm"
            >
              <option value="">—</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.is_active ? b.name : `${b.name} (вимкнено)`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="description" className="text-sm font-medium">Опис</label>
          <Textarea
            id="description"
            name="description"
            rows={4}
            defaultValue={product?.description ?? ''}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="attributes" className="text-sm font-medium">Атрибути (JSON)</label>
          <Textarea
            id="attributes"
            name="attributes"
            rows={3}
            className="font-mono"
            defaultValue={product?.attributes ? JSON.stringify(product.attributes, null, 2) : ''}
          />
        </div>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={product?.is_active ?? true}
            className="h-4 w-4"
          />
          <span className="text-sm font-medium">Активний</span>
        </label>

        {isNew && (
          <p className="text-xs text-muted-foreground">
            Фото виробника автоматично підтягнеться за назвою після створення товару.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit">{isNew ? 'Створити' : 'Зберегти'}</Button>
          <Button variant="outline" nativeButton={false} render={<Link href="/admin/products" />}>
            Скасувати
          </Button>
          {!isNew && <DeleteProductButton id={Number(id)} />}
        </div>
      </form>

      {!isNew && (
        <section className="mt-8 max-w-2xl rounded-xl border bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">Фото товару</h2>
          {images.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {images.map((src, idx) => (
                <Image
                  key={`${src}-${idx}`}
                  src={src}
                  alt={product?.name ?? 'Фото товару'}
                  width={112}
                  height={112}
                  unoptimized
                  className="h-28 w-28 rounded-lg border bg-muted object-cover"
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Фото ще не додано.</p>
          )}
          {imageResult === 'notfound' && (
            <p className="mt-2 text-sm text-destructive">
              Не вдалося знайти фото виробника за назвою товару.
            </p>
          )}
          <form action={handleFindImage} className="mt-3">
            <Button type="submit" variant="outline" size="sm">
              Підтягнути фото виробника
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            Шукає зображення за назвою на офіційному сайті бренду, потім в інтернеті.
          </p>
        </section>
      )}

      {!isNew && (
        <section className="mt-8 max-w-2xl rounded-xl border bg-white p-5">
          <h2 className="mb-3 text-base font-semibold">Історія цін</h2>
          {priceHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Змін ціни ще не зафіксовано.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Дата</th>
                    <th className="py-2 pr-3 font-medium">Було → Стало</th>
                    <th className="py-2 pr-3 font-medium">Стара ціна</th>
                    <th className="py-2 font-medium">Причина</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {priceHistory.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                        {formatKyivDateTime(row.created_at)}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap font-medium tabular-nums">
                        {row.old_price != null ? formatPrice(Number(row.old_price)) : '—'} →{' '}
                        {formatPrice(Number(row.new_price))}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground tabular-nums">
                        {row.new_compare_at_price != null
                          ? formatPrice(Number(row.new_compare_at_price))
                          : '—'}
                      </td>
                      <td className="py-2 text-muted-foreground">{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
