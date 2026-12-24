import { Dog, Cat, Fish, Bird, Rat, Turtle } from 'lucide-react'
import type { PetType } from '@/lib/pet-categories'

const PET_ICONS = {
  dog: Dog, cat: Cat, aquatic: Fish, bird: Bird, small_pet: Rat, reptile: Turtle,
}

export function PetIcon({ type, className = 'size-5' }: { type: PetType; className?: string }) {
  const Icon = PET_ICONS[type]
  return <Icon aria-hidden="true" className={className} strokeWidth={1.8} />
}
