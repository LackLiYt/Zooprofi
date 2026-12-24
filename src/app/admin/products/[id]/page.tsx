import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { updateProduct, createProduct } from '@/lib/admin/actions'
import { getCategories, getBrands } from '@/lib/queries/products'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DeleteProductButton } from '@/components/admin/delete-product-button'
import { PetCategoryFields } from '@/components/admin/pet-category-fields'
import { getPetByType, petFallbackSlug } from '@/lib/pet-categories'
import Link from 'next/link'

interface Props {
  params: Promise<{ id: string }>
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
}

export default async function AdminProductEditPage({ params }: Props) {
  const { id } = await params
  const isNew = id === 'new'

  const supabase = await createClient()
  const [categories, brands] = await Promise.all([getCategories(), getBrands()])

  let product: ProductEdit | null = null
  if (!isNew) {
    const { data } = await supabase
      .from('products')
      .select('sku, name, slug, description, price, compare_at_price, stock_qty, category_id, brand_id, attributes, is_active')
      .eq('id', Number(id))
      .single()
    if (!data) notFound()
    product = data as unknown as ProductEdit
  }

  async function handleSubmit(formData: FormData) {
    'use server'

    const raw = Object.fromEntries(formData)
    const petType = typeof raw.pet_type === 'string' ? raw.pet_type : ''
    const selectedCategoryId = Number(raw.category_id) || null
    const availableCategories = await getCategories()
    let selectedCategory = availableCategories.find(c => c.id === selectedCategoryId)
    if (petType) {
      if (!getPetByType(petType)) throw new Error('Невідомий тип тварини.')
      if (!selectedCategory) selectedCategory = availableCategories.find(c => c.slug === petFallbackSlug(petType))
      if (!selectedCategory || selectedCategory.pet_type !== petType) throw new Error('Оберіть категорію для відповідного типу тварини.')
    } else if (raw.is_active === 'on') {
      throw new Error('Для активного товару оберіть тип тварини.')
    } else if (getPetByType(selectedCategory?.pet_type)) {
      throw new Error('Категорія має відповідати типу тварини.')
    }
    const data: Record<string, unknown> = {
      sku: raw.sku,
      name: raw.name,
      slug: raw.slug,
      description: raw.description,
      category_id: selectedCategory?.id ?? null,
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
            <Input id="price" name="price" type="number" step="0.01" defaultValue={product?.price ?? ''} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="compare_at_price" className="text-sm font-medium">Стара ціна</label>
            <Input id="compare_at_price" name="compare_at_price" type="number" step="0.01" defaultValue={product?.compare_at_price ?? ''} />
          </div>
          <div className="space-y-2">
            <label htmlFor="stock_qty" className="text-sm font-medium">Кількість</label>
            <Input id="stock_qty" name="stock_qty" type="number" defaultValue={product?.stock_qty ?? ''} required />
          </div>
          <PetCategoryFields categories={categories} initialCategoryId={product?.category_id} />
          <div className="space-y-2">
            <label htmlFor="brand_id" className="text-sm font-medium">Бренд</label>
            <select id="brand_id" name="brand_id" defaultValue={product?.brand_id ?? ''}
              className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
              <option value="">—</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="description" className="text-sm font-medium">Опис</label>
          <Textarea id="description" name="description" rows={4} defaultValue={product?.description ?? ''} />
        </div>

        <div className="space-y-2">
          <label htmlFor="attributes" className="text-sm font-medium">Атрибути (JSON)</label>
          <Textarea id="attributes" name="attributes" rows={3} className="font-mono" defaultValue={product?.attributes ? JSON.stringify(product.attributes, null, 2) : ''} />
        </div>

        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_active" defaultChecked={product?.is_active ?? true} className="h-4 w-4" />
          <span className="text-sm font-medium">Активний</span>
        </label>

        <div className="flex gap-4">
          <Button type="submit">{isNew ? 'Створити' : 'Зберегти'}</Button>
          <Link href="/admin/products">
            <Button variant="outline">Скасувати</Button>
          </Link>
          {!isNew && <DeleteProductButton id={Number(id)} />}
        </div>
      </form>
    </div>
  )
}
