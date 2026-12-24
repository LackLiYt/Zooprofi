export const PET_CATEGORIES = [
  { petType: 'dog', slug: 'sobakam', label: 'Собакам', title: 'Товари для собак' },
  { petType: 'cat', slug: 'kotam', label: 'Котам', title: 'Товари для котів' },
  { petType: 'aquatic', slug: 'rybam', label: 'Рибам', title: 'Товари для риб' },
  { petType: 'bird', slug: 'ptakham', label: 'Птахам', title: 'Товари для птахів' },
  { petType: 'small_pet', slug: 'gryzunam', label: 'Гризунам', title: 'Товари для гризунів' },
  { petType: 'reptile', slug: 'reptiliyam', label: 'Рептиліям', title: 'Товари для рептилій' },
] as const

export type PetType = (typeof PET_CATEGORIES)[number]['petType']
export const getPetCategory = (slug: string) => PET_CATEGORIES.find(p => p.slug === slug)
export const getPetByType = (type: string | null | undefined) => PET_CATEGORIES.find(p => p.petType === type)
export const petFallbackSlug = (type: string) => `pet-${type.replaceAll('_', '-')}-other`
