'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useMemo } from 'react'
import { PET_CATEGORIES } from '@/lib/pet-categories'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface Props {
  categories: { id: number; name: string; slug: string; pet_type: string | null }[]
  brands: { id: number; name: string; slug: string }[]
}

const ALL_VALUE = '__all__'

export function SearchFilters({ categories, brands }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const petType = searchParams.get('pet_type') ?? ''
  const categorySlug = searchParams.get('category') ?? ''
  const brandSlug = searchParams.get('brand') ?? ''

  const visibleCategories = useMemo(
    () => categories.filter((cat) => !petType || cat.pet_type === petType),
    [categories, petType]
  )

  const petItems = useMemo(
    () =>
      Object.fromEntries([
        [ALL_VALUE, 'Всі тварини'],
        ...PET_CATEGORIES.map((p) => [p.petType, p.label]),
      ]),
    []
  )

  const categoryItems = useMemo(
    () =>
      Object.fromEntries([
        [ALL_VALUE, 'Всі категорії'],
        ...visibleCategories.map((cat) => [
          cat.slug,
          `${cat.name}${
            !petType && cat.pet_type
              ? ` · ${PET_CATEGORIES.find((p) => p.petType === cat.pet_type)?.label ?? cat.pet_type}`
              : ''
          }`,
        ]),
      ]),
    [visibleCategories, petType]
  )

  const brandItems = useMemo(
    () =>
      Object.fromEntries([
        [ALL_VALUE, 'Всі бренди'],
        ...brands.map((b) => [b.slug, b.name]),
      ]),
    [brands]
  )

  const navigate = useCallback(
    (key: string, value: string) => {
      const normalized = value === ALL_VALUE ? '' : value
      const params = new URLSearchParams(searchParams.toString())
      params.delete('page')
      if (normalized) params.set(key, normalized)
      else params.delete(key)
      if (key === 'pet_type' && normalized) {
        const previous = categories.find((c) => c.slug === params.get('category'))
        if (previous && previous.pet_type !== normalized) params.delete('category')
      }
      router.push(`/search?${params.toString()}`)
    },
    [searchParams, categories, router]
  )

  return (
    <div className="mb-6 flex flex-wrap gap-2.5">
      <Select
        value={petType || ALL_VALUE}
        onValueChange={(v) => navigate('pet_type', v ?? ALL_VALUE)}
        items={petItems}
      >
        <SelectTrigger
          id="search-pet-type"
          name="pet_type"
          aria-label="Фільтр за типом тварини"
          className="min-w-40"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start">
          <SelectItem value={ALL_VALUE}>Всі тварини</SelectItem>
          {PET_CATEGORIES.map((p) => (
            <SelectItem key={p.petType} value={p.petType}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={categorySlug || ALL_VALUE}
        onValueChange={(v) => navigate('category', v ?? ALL_VALUE)}
        items={categoryItems}
      >
        <SelectTrigger
          id="search-category"
          name="category"
          aria-label="Фільтр за категорією"
          className="min-w-48"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start">
          <SelectItem value={ALL_VALUE}>Всі категорії</SelectItem>
          {visibleCategories.map((cat) => (
            <SelectItem key={cat.id} value={cat.slug}>
              {categoryItems[cat.slug]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={brandSlug || ALL_VALUE}
        onValueChange={(v) => navigate('brand', v ?? ALL_VALUE)}
        items={brandItems}
      >
        <SelectTrigger
          id="search-brand"
          name="brand"
          aria-label="Фільтр за брендом"
          className="min-w-40"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} align="start">
          <SelectItem value={ALL_VALUE}>Всі бренди</SelectItem>
          {brands.map((b) => (
            <SelectItem key={b.id} value={b.slug}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
