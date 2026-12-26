'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { PET_CATEGORIES } from '@/lib/pet-categories'
import { Button } from '@/components/ui/button'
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

function FilterRadio({
  name,
  checked,
  onChange,
  children,
}: {
  name: string
  checked: boolean
  onChange: () => void
  children: React.ReactNode
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-base transition-colors hover:bg-muted has-[:checked]:bg-brand/10">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="size-5 shrink-0 accent-brand"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}

export function SearchFilters({ categories, brands }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const petType = searchParams.get('pet_type') ?? ''
  const categorySlug = searchParams.get('category') ?? ''
  const brandSlug = searchParams.get('brand') ?? ''

  const [open, setOpen] = useState(false)
  const [draftPet, setDraftPet] = useState(petType)
  const [draftCategory, setDraftCategory] = useState(categorySlug)
  const [draftBrand, setDraftBrand] = useState(brandSlug)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const activeCount = [petType, categorySlug, brandSlug].filter(Boolean).length

  const visibleCategories = useMemo(
    () => categories.filter((cat) => !petType || cat.pet_type === petType),
    [categories, petType]
  )

  const visibleDraftCategories = useMemo(
    () => categories.filter((cat) => !draftPet || cat.pet_type === draftPet),
    [categories, draftPet]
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

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    function closeOnDesktop() {
      if (desktop.matches) dialogRef.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  function openDrawer() {
    setDraftPet(petType)
    setDraftCategory(categorySlug)
    setDraftBrand(brandSlug)
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    setOpen(true)
  }

  function closeDrawer() {
    dialogRef.current?.close()
    setOpen(false)
  }

  function applyFilters(pet: string, category: string, brand: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('page')
    if (pet) params.set('pet_type', pet)
    else params.delete('pet_type')
    if (category) params.set('category', category)
    else params.delete('category')
    if (brand) params.set('brand', brand)
    else params.delete('brand')
    const qs = params.toString()
    router.push(qs ? `/search?${qs}` : '/search')
    closeDrawer()
  }

  function handleDraftPet(value: string) {
    setDraftPet(value)
    if (value && draftCategory) {
      const cat = categories.find((c) => c.slug === draftCategory)
      if (cat && cat.pet_type !== value) setDraftCategory('')
    }
  }

  return (
    <>
      <div className="mb-6 md:hidden">
        <button
          type="button"
          onClick={openDrawer}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="flex min-h-11 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Фільтри
          {activeCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-text-on-brand">
              {activeCount}
            </span>
          )}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="mobile-filters-title"
        onClose={() => setOpen(false)}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-white p-0 text-gray-900 backdrop:bg-black/40 md:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h2 id="mobile-filters-title" className="text-lg font-semibold">
              Фільтри
            </h2>
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Закрити фільтри"
              className="flex size-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">
            <fieldset>
              <legend className="mb-1 px-1 text-sm font-semibold text-muted-foreground">
                Тип тварини
              </legend>
              <FilterRadio
                name="filter-pet-type"
                checked={draftPet === ''}
                onChange={() => handleDraftPet('')}
              >
                Всі тварини
              </FilterRadio>
              {PET_CATEGORIES.map((p) => (
                <FilterRadio
                  key={p.petType}
                  name="filter-pet-type"
                  checked={draftPet === p.petType}
                  onChange={() => handleDraftPet(p.petType)}
                >
                  {p.label}
                </FilterRadio>
              ))}
            </fieldset>

            <fieldset>
              <legend className="mb-1 px-1 text-sm font-semibold text-muted-foreground">
                Категорія
              </legend>
              <FilterRadio
                name="filter-category"
                checked={draftCategory === ''}
                onChange={() => setDraftCategory('')}
              >
                Всі категорії
              </FilterRadio>
              {visibleDraftCategories.map((cat) => (
                <FilterRadio
                  key={cat.id}
                  name="filter-category"
                  checked={draftCategory === cat.slug}
                  onChange={() => setDraftCategory(cat.slug)}
                >
                  {cat.name}
                </FilterRadio>
              ))}
            </fieldset>

            <fieldset>
              <legend className="mb-1 px-1 text-sm font-semibold text-muted-foreground">
                Бренд
              </legend>
              <FilterRadio
                name="filter-brand"
                checked={draftBrand === ''}
                onChange={() => setDraftBrand('')}
              >
                Всі бренди
              </FilterRadio>
              {brands.map((b) => (
                <FilterRadio
                  key={b.id}
                  name="filter-brand"
                  checked={draftBrand === b.slug}
                  onChange={() => setDraftBrand(b.slug)}
                >
                  {b.name}
                </FilterRadio>
              ))}
            </fieldset>
          </div>

          <div className="space-y-2 border-t border-gray-100 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Button
              type="button"
              size="lg"
              className="min-h-11 w-full"
              onClick={() => applyFilters(draftPet, draftCategory, draftBrand)}
            >
              Застосувати
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => {
                setDraftPet('')
                setDraftCategory('')
                setDraftBrand('')
                applyFilters('', '', '')
              }}
            >
              Скинути все
            </Button>
          </div>
        </div>
      </dialog>

      <div className="mb-6 hidden flex-wrap gap-2.5 md:flex">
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
    </>
  )
}
