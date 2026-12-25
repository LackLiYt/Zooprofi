'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback } from 'react'
import { PET_CATEGORIES } from '@/lib/pet-categories'

interface Props {
  categories: { id: number; name: string; slug: string; pet_type: string | null }[]
  brands: { id: number; name: string; slug: string }[]
}

export function SearchFilters({ categories, brands }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const petType = searchParams.get('pet_type') ?? ''
  const categorySlug = searchParams.get('category') ?? ''
  const brandSlug = searchParams.get('brand') ?? ''

  const navigate = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (value) params.set(key, value)
      else params.delete(key)
      if (key === 'pet_type' && value) {
        const previous = categories.find((c) => c.slug === params.get('category'))
        if (previous && previous.pet_type !== value) params.delete('category')
      }
      router.push(`/search?${params.toString()}`)
    },
    [searchParams, categories, router]
  )

  return (
    <div className="mb-6 flex flex-wrap gap-2">
      <select
        id="search-pet-type"
        name="pet_type"
        aria-label="Фільтр за типом тварини"
        value={petType}
        onChange={(e) => navigate('pet_type', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі тварини</option>
        {PET_CATEGORIES.map((p) => (
          <option key={p.petType} value={p.petType}>
            {p.label}
          </option>
        ))}
      </select>

      <select
        id="search-category"
        name="category"
        aria-label="Фільтр за категорією"
        value={categorySlug}
        onChange={(e) => navigate('category', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі категорії</option>
        {categories
          .filter((cat) => !petType || cat.pet_type === petType)
          .map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
              {!petType && cat.pet_type
                ? ` · ${PET_CATEGORIES.find((p) => p.petType === cat.pet_type)?.label ?? cat.pet_type}`
                : ''}
            </option>
          ))}
      </select>

      <select
        id="search-brand"
        name="brand"
        aria-label="Фільтр за брендом"
        value={brandSlug}
        onChange={(e) => navigate('brand', e.target.value)}
        className="rounded-md border px-3 py-1.5 text-base"
      >
        <option value="">Всі бренди</option>
        {brands.map((b) => (
          <option key={b.id} value={b.slug}>
            {b.name}
          </option>
        ))}
      </select>
    </div>
  )
}
