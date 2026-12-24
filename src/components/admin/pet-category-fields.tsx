'use client'
import { useState } from 'react'
import { PET_CATEGORIES, getPetByType, petFallbackSlug } from '@/lib/pet-categories'

type Category = { id: number; name: string; slug: string; pet_type: string | null }
const selectClass = 'flex h-9 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

export function PetCategoryFields({ categories, initialCategoryId }: { categories: Category[]; initialCategoryId?: number | null }) {
  const selected = categories.find(c => c.id === initialCategoryId)
  const [pet, setPet] = useState(selected?.pet_type && getPetByType(selected.pet_type) ? selected.pet_type : '')
  const [category, setCategory] = useState(selected ? String(selected.id) : '')
  const options = categories.filter(c => pet ? c.pet_type === pet : !getPetByType(c.pet_type))

  function choosePet(value: string) {
    setPet(value)
    const current = categories.find(c => String(c.id) === category)
    if (current?.pet_type === value) return
    const fallback = categories.find(c => c.slug === petFallbackSlug(value) && c.pet_type === value)
    setCategory(fallback ? String(fallback.id) : '')
  }

  return <>
    <div className="space-y-2">
      <label htmlFor="pet_type" className="text-sm font-medium">Для кого товар</label>
      <select id="pet_type" name="pet_type" required className={selectClass} value={pet} onChange={e => choosePet(e.target.value)}>
        <option value="">Оберіть тварину</option>
        {PET_CATEGORIES.map(p => <option key={p.petType} value={p.petType}>{p.label}</option>)}
      </select>
      <p className="text-xs text-muted-foreground">Визначає, у якому розділі каталогу показувати товар.</p>
    </div>
    <div className="space-y-2">
      <label htmlFor="category_id" className="text-sm font-medium">Категорія товару</label>
      <select id="category_id" name="category_id" className={selectClass} value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">Оберіть категорію</option>
        {options.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {pet && !options.length && <p className="text-xs text-muted-foreground">Для цього типу ще немає категорій.</p>}
    </div>
  </>
}
