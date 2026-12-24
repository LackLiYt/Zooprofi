export const PET_TYPE_OPTIONS = [
  { value: 'dog', label: 'Собакам' },
  { value: 'cat', label: 'Котам' },
  { value: 'aquatic', label: 'Рибкам' },
  { value: 'bird', label: 'Птахам' },
  { value: 'small_pet', label: 'Гризунам' },
  { value: 'reptile', label: 'Рептиліям' },
] as const

export type PetType = (typeof PET_TYPE_OPTIONS)[number]['value']

export function isPetType(value: unknown): value is PetType {
  return PET_TYPE_OPTIONS.some((p) => p.value === value)
}

const patterns: Record<PetType, RegExp> = {
  dog: /^(?:собак[а-яіїєґ]*|собач[а-яіїєґ]*|пс(?:а|и|ів|ам|ами)?|цуцен[а-яіїєґ]*|щен[а-яіїєґ]*|пес|песик[а-яіїєґ]*|соб|дог|dog(?:s|gy)?|pupp(?:y|ies)|canine)$/,
  cat: /^(?:кот(?:а|и|ів|у|ом|ам|ами|ах|яч[а-яіїєґ]*|ч[а-яіїєґ]*|ен[а-яіїєґ]*|ик[а-яіїєґ]*)?|кіт|кіт[а-яіїєґ]+|кіш[а-яіїєґ]*|кош(?:ка|ки|ек|кам|ач[а-яіїєґ]*|ен[а-яіїєґ]*|еч[а-яіїєґ]*)|киц[а-яіїєґ]*|cat(?:s)?|kitten(?:s)?|feline)$/,
  aquatic: /^(?:акваріум[а-яіїєґ]*|аквариум[а-яіїєґ]*|рибк[а-яіїєґ]*|рибок|рыбк[а-яіїєґ]*|рыбок|aquarium|aquatic|аква)$/,
  bird: /^(?:птах[а-яіїєґ]*|пташ[а-яіїєґ]*|птиц[а-яіїєґ]*|папуг[а-яіїєґ]*|попуга[а-яіїєґ]*|канар[а-яіїєґ]*|bird(?:s)?|parrot(?:s)?|avian)$/,
  small_pet: /^(?:гризун[а-яіїєґ]*|грызун[а-яіїєґ]*|хом[яʼ’']?як[а-яіїєґ]*|хомяк[а-яіїєґ]*|морськ[а-яіїєґ]*|шиншил[а-яіїєґ]*|rabbit(?:s)?|rodent(?:s)?|hamster(?:s)?|small_pet)$/,
  reptile: /^(?:рептил[а-яіїєґ]*|плазун[а-яіїєґ]*|тераріум[а-яіїєґ]*|террариум[а-яіїєґ]*|черепах[а-яіїєґ]*|reptile(?:s)?|terrarium)$/,
}

const falseCatWords = /^(?:котлет[а-яіїєґ]*|котел[а-яіїєґ]*|котуш[а-яіїєґ]*|котл[а-яіїєґ]*|котон[а-яіїєґ]*)$/

function detect(text: string | null | undefined): PetType[] {
  const tokens = (text ?? '').normalize('NFKC').toLowerCase().match(/[\p{L}]+(?:['’ʼ][\p{L}]+)*/gu) ?? []
  const hits = new Set<PetType>()
  if (/^(?:fish|риби|рыбы|риб|рыб)$/iu.test((text ?? "").trim())) hits.add("aquatic")
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const prev = tokens[i - 1] ?? ''
    const next = tokens[i + 1] ?? ''
    for (const { value } of PET_TYPE_OPTIONS) {
      if (value === 'cat' && falseCatWords.test(token)) continue
      // Avoid ingredient descriptions (e.g. "з м'ясом кролика", "з рибою").
      if (value === 'small_pet' && token.startsWith('морськ') && !/^(?:свинк|свинок|свинк[а-яіїєґ]+)$/.test(next)) continue
      if (patterns[value].test(token)) hits.add(value)
    }
    if (/^(?:для|корм|for)$/.test(prev)) {
      if (/^(?:риб|риби|рыб|рыбы|fish)$/.test(token)) hits.add('aquatic')
      if (/^(?:кролик[а-яіїєґ]*|крол[іи]в|щур[а-яіїєґ]*|кры[сc][а-яіїєґ]*|rat(?:s)?|guinea)$/.test(token)) hits.add('small_pet')
    }
  }
  return [...hits]
}

export interface PetInference {
  petType: PetType | null
  candidates: PetType[]
  source: 'name' | 'group' | 'catalog' | 'unknown'
}

// Explicit product name is more reliable than the supplier's broad hierarchy.
// A matched product's known pet type is authoritative for existing catalog entries.
export function inferPetType(
  name: string | null | undefined,
  group?: string | null,
  existingType?: unknown,
): PetInference {
  if (isPetType(existingType)) return { petType: existingType, candidates: [existingType], source: 'catalog' }
  for (const [text, source] of [[name, 'name'], [group, 'group']] as const) {
    const candidates = detect(text)
    if (candidates.length) return { petType: candidates.length === 1 ? candidates[0] : null, candidates, source }
  }
  return { petType: null, candidates: [], source: 'unknown' }
}

export interface ImportCategory {
  id: number
  slug: string
  pet_type: string | null
}

export function chooseImportCategory(categories: ImportCategory[], petType: PetType, name: string, group?: string | null) {
  const matching = categories.filter((c) => c.pet_type === petType)
  const text = `${name} ${group ?? ''}`.toLowerCase()
  const tokens = text.match(/[\p{L}]+/gu) ?? []
  const dry = tokens.some((t) => /^(?:сух[а-яіїєґ]*|dry)$/.test(t))
  const wet = tokens.some((t) => /^(?:волог[а-яіїєґ]*|влажн[а-яіїєґ]*|wet|консерв[а-яіїєґ]*)$/.test(t))
  const treat = tokens.some((t) => /^(?:ласощ[а-яіїєґ]*|лакомств[а-яіїєґ]*|treats?)$/.test(t))
  const litter = tokens.some((t) => /^(?:наповнювач[а-яіїєґ]*|наполнитель[а-яіїєґ]*|litter)$/.test(t))
  const preferred = petType === 'cat' && litter ? ['cat-litter']
    : treat ? petType === 'dog' ? ['treats'] : petType === 'cat' ? ['cat-treats'] : []
    : dry && !wet ? petType === 'dog' ? ['dry-food'] : petType === 'cat' ? ['cat-dry-food'] : []
    : wet && !dry ? petType === 'dog' ? ['wet-food'] : petType === 'cat' ? ['cat-wet-food'] : []
    : []
  for (const slug of [...preferred, `pet-${petType.replace(/_/g, '-')}-other`]) {
    const found = matching.find((c) => c.slug === slug)
    if (found) return found
  }
  return null
}
