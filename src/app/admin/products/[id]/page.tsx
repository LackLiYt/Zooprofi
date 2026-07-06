import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { updateProduct, createProduct } from '@/lib/admin/actions'
import { getCategories, getBrands } from '@/lib/queries/products'

interface Props {
  params: Promise<{ id: string }>
}

export default async function AdminProductEditPage({ params }: Props) {
  const { id } = await params
  const isNew = id === 'new'

  const supabase = await createClient()
  const [categories, brands] = await Promise.all([getCategories(), getBrands()])

  let product: any = null
  if (!isNew) {
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('id', Number(id))
      .single()
    if (!data) notFound()
    product = data
  }

  async function handleSubmit(formData: FormData) {
    'use server'

    const raw = Object.fromEntries(formData)
    const data: Record<string, unknown> = {
      sku: raw.sku,
      name: raw.name,
      slug: raw.slug,
      description: raw.description,
      category_id: Number(raw.category_id) || null,
      brand_id: Number(raw.brand_id) || null,
      price: Number(raw.price),
      compare_at_price: raw.compare_at_price ? Number(raw.compare_at_price) : null,
      stock_qty: Number(raw.stock_qty),
      is_active: raw.is_active === 'on',
      source: 'manual',
      attributes: raw.attributes ? JSON.parse(raw.attributes as string) : null,
    }

    if (isNew) {
      const newId = await createProduct(data)
      redirect(`/admin/products/${newId}`)
    } else {
      await updateProduct(Number(id), data)
      redirect(`/admin/products/${id}`)
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">
        {isNew ? 'Новий товар' : `Редагувати: ${product?.name}`}
      </h1>

      <form action={handleSubmit} className="max-w-2xl space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sku" className="block text-sm font-medium">SKU</label>
            <input id="sku" name="sku" defaultValue={product?.sku} required
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="name" className="block text-sm font-medium">Назва</label>
            <input id="name" name="name" defaultValue={product?.name} required
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="slug" className="block text-sm font-medium">Slug</label>
            <input id="slug" name="slug" defaultValue={product?.slug} required
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="price" className="block text-sm font-medium">Ціна (грн)</label>
            <input id="price" name="price" type="number" step="0.01" defaultValue={product?.price}
              required className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="compare_at_price" className="block text-sm font-medium">Стара ціна</label>
            <input id="compare_at_price" name="compare_at_price" type="number" step="0.01"
              defaultValue={product?.compare_at_price ?? ''}
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="stock_qty" className="block text-sm font-medium">Кількість</label>
            <input id="stock_qty" name="stock_qty" type="number" defaultValue={product?.stock_qty}
              required className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="category_id" className="block text-sm font-medium">Категорія</label>
            <select id="category_id" name="category_id" defaultValue={product?.category_id ?? ''}
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm">
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="brand_id" className="block text-sm font-medium">Бренд</label>
            <select id="brand_id" name="brand_id" defaultValue={product?.brand_id ?? ''}
              className="mt-1 block w-full rounded-md border px-3 py-2 text-sm">
              <option value="">—</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-sm font-medium">Опис</label>
          <textarea id="description" name="description" rows={4}
            defaultValue={product?.description ?? ''}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm" />
        </div>

        <div>
          <label htmlFor="attributes" className="block text-sm font-medium">
            Атрибути (JSON)
          </label>
          <textarea id="attributes" name="attributes" rows={3}
            defaultValue={product?.attributes ? JSON.stringify(product.attributes, null, 2) : ''}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm font-mono" />
        </div>

        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_active" defaultChecked={product?.is_active ?? true} />
          <span className="text-sm font-medium">Активний</span>
        </label>

        <div className="flex gap-4">
          <button type="submit"
            className="rounded-md bg-primary px-6 py-2 text-sm font-medium text-primary-foreground">
            {isNew ? 'Створити' : 'Зберегти'}
          </button>
          <a href="/admin/products"
            className="rounded-md border px-6 py-2 text-sm">
            Скасувати
          </a>
        </div>
      </form>
    </div>
  )
}
