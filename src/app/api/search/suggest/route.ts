import { NextResponse } from 'next/server'
import { getActiveProducts } from '@/lib/queries/products'
import { getPetByType } from '@/lib/pet-categories'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

const PET_FOR_LABEL: Record<string, string> = {
  dog: 'для собак',
  cat: 'для котів',
  aquatic: 'для риб',
  bird: 'для птахів',
  small_pet: 'для гризунів',
  reptile: 'для рептилій',
}

function shortenProductQuery(name: string): string {
  return name
    .replace(/\s+\d+(?:[.,]\d+)?\s*(?:кг|г|л|мл|шт|kg|g|ml|l)\b.*$/i, '')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
    .trim()
}

export async function GET(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`search:suggest:${ip}`, 120, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 120)
  if (q.length < 1) {
    return NextResponse.json({ suggestions: [], categories: [], items: [], totalCount: 0 })
  }

  const { products, count } = await getActiveProducts({ search: q, limit: 12 })
  const qLower = q.toLowerCase()

  const suggestionSet = new Set<string>()
  const brandPetCombos = new Set<string>()
  const categoryMap = new Map<string, { slug: string; name: string; label: string }>()

  for (const p of products) {
    const brandName = p.brand?.name?.trim()
    const petType = p.category?.pet_type ?? null

    if (brandName && petType && PET_FOR_LABEL[petType]) {
      brandPetCombos.add(`${brandName} ${PET_FOR_LABEL[petType]}`.toLowerCase())
    }
    if (brandName && brandName.toLowerCase().includes(qLower)) {
      suggestionSet.add(brandName.toLowerCase())
    }

    if (p.category?.slug && p.category?.name && !categoryMap.has(p.category.slug)) {
      const pet = getPetByType(petType)
      const label = pet ? `${p.category.name} · ${pet.label}` : p.category.name
      categoryMap.set(p.category.slug, {
        slug: p.category.slug,
        name: p.category.name,
        label,
      })
    }
  }

  const suggestions: string[] = []
  const pushSuggestion = (value: string) => {
    const clean = value.trim().toLowerCase()
    if (!clean || clean === qLower || suggestions.includes(clean)) return
    suggestions.push(clean)
  }

  for (const combo of brandPetCombos) {
    if (suggestions.length >= 5) break
    pushSuggestion(combo)
  }
  for (const b of suggestionSet) {
    if (suggestions.length >= 5) break
    pushSuggestion(b)
  }
  for (const p of products) {
    if (suggestions.length >= 5) break
    pushSuggestion(shortenProductQuery(p.name))
  }

  return NextResponse.json(
    {
      suggestions,
      categories: Array.from(categoryMap.values()).slice(0, 4),
      items: products.slice(0, 5).map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        price: p.price,
        compareAtPrice: p.compare_at_price,
        currency: p.currency,
        image: p.images?.[0] ?? null,
      })),
      totalCount: count,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
