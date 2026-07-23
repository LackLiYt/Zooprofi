'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'

interface Props {
  categories: { id: number; name: string; slug: string }[]
  brands: { id: number; name: string; slug: string }[]
}

export function SearchFilters({ categories, brands }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const q = searchParams.get('q') ?? ''
  const petType = searchParams.get('pet_type') ?? ''
  const categorySlug = searchParams.get('category') ?? ''
  const brandSlug = searchParams.get('brand') ?? ''

  const navigate = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams()
      if (q) params.set('q', q)
      if (value) params.set(key, value)
      router.push(`/search?${params.toString()}`)
    },
    [q, router],
  )

  return (
    <div className="mb-6 flex flex-wrap gap-2">
      <select
        defaultValue={petType}
        onChange={(e) => navigate('pet_type', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі тварини</option>
        <option value="cat">Коти</option>
        <option value="dog">Собаки</option>
        <option value="bird">Птахи</option>
        <option value="small_pet">Гризуни</option>
        <option value="aquatic">Риби</option>
      </select>

      <select
        defaultValue={categorySlug}
        onChange={(e) => navigate('category', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі категорії</option>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.slug}>{cat.name}</option>
        ))}
      </select>

      <select
        defaultValue={brandSlug}
        onChange={(e) => navigate('brand', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі бренди</option>
        {brands.map((b) => (
          <option key={b.id} value={b.slug}>{b.name}</option>
        ))}
      </select>
    </div>
  )
}
