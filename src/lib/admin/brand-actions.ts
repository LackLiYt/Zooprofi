'use server'

import { revalidatePath } from 'next/cache'
import { requireStaff } from '@/lib/auth/require-staff'
import { cleanSpaces } from '@/lib/imports/normalize'

const TRANSLIT_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ye',
  ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'yi', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '',
  ю: 'yu', я: 'ya', ы: 'y', э: 'e', ё: 'yo', ъ: '',
}

function slugifyBrand(input: string): string {
  const lower = cleanSpaces(input).toLowerCase()
  const translit = Array.from(lower)
    .map((ch) => (ch in TRANSLIT_MAP ? TRANSLIT_MAP[ch] : ch))
    .join('')
  return translit
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function revalidateBrandPaths() {
  revalidatePath('/')
  revalidatePath('/search')
  revalidatePath('/admin/brands')
  revalidatePath('/admin/products')
  revalidatePath('/admin/products/[id]', 'page')
  revalidatePath('/admin/promotions')
  revalidatePath('/admin/promotions/import')
}

export interface AdminBrandRow {
  id: number
  name: string
  slug: string
  logo_url: string | null
  is_active: boolean
  products_count: number
  aliases: Array<{ id: number; raw_text: string }>
  created_at: string
}

export async function getAdminBrands(): Promise<AdminBrandRow[]> {
  const { supabase } = await requireStaff()

  const [{ data: brands }, { data: products }, { data: aliases }] = await Promise.all([
    supabase
      .from('brands')
      .select('id, name, slug, logo_url, is_active, created_at')
      .order('name', { ascending: true }),
    supabase.from('products').select('brand_id'),
    supabase
      .from('product_aliases')
      .select('id, raw_text, brand_id')
      .eq('entity_type', 'brand')
      .order('raw_text', { ascending: true }),
  ])

  const countByBrand = new Map<number, number>()
  for (const p of products ?? []) {
    if (p.brand_id) {
      countByBrand.set(p.brand_id, (countByBrand.get(p.brand_id) ?? 0) + 1)
    }
  }

  const aliasesByBrand = new Map<number, Array<{ id: number; raw_text: string }>>()
  for (const a of aliases ?? []) {
    if (!a.brand_id) continue
    const list = aliasesByBrand.get(a.brand_id) ?? []
    list.push({ id: a.id, raw_text: a.raw_text })
    aliasesByBrand.set(a.brand_id, list)
  }

  return (brands ?? []).map((b) => ({
    ...b,
    products_count: countByBrand.get(b.id) ?? 0,
    aliases: aliasesByBrand.get(b.id) ?? [],
  }))
}

export async function createBrand(input: {
  name: string
  slug?: string
  aliases?: string[]
}): Promise<{ id: number; name: string; slug: string }> {
  const { supabase, user } = await requireStaff()

  const name = cleanSpaces(input.name)
  if (!name) throw new Error('Вкажіть назву бренду')

  const slug = slugifyBrand(input.slug?.trim() || name)
  if (!slug) throw new Error('Не вдалося сформувати коректний slug')

  // Return existing brand cleanly if same slug already exists (reactivating if disabled)
  const { data: existing } = await supabase
    .from('brands')
    .select('id, name, slug, is_active')
    .eq('slug', slug)
    .maybeSingle()

  let brand: { id: number; name: string; slug: string } | null = existing
    ? { id: existing.id, name: existing.name, slug: existing.slug }
    : null

  if (existing && !existing.is_active) {
    await supabase.from('brands').update({ is_active: true }).eq('id', existing.id)
  }

  if (!brand) {
    const { data: inserted, error } = await supabase
      .from('brands')
      .insert({ name, slug, is_active: true })
      .select('id, name, slug')
      .single()

    if (error || !inserted) {
      throw new Error(error?.message ?? 'Не вдалося створити бренд')
    }
    brand = inserted

    await supabase.from('admin_audit_log').insert({
      actor_id: user.id,
      action: 'create',
      target_table: 'brands',
      target_id: String(brand.id),
      details: { name: brand.name, slug: brand.slug },
    })
  }

  const rawAliases = new Set<string>([name.toLowerCase()])
  for (const a of input.aliases ?? []) {
    const cleaned = cleanSpaces(a).toLowerCase()
    if (cleaned) rawAliases.add(cleaned)
  }

  for (const rawText of rawAliases) {
    const { data: conflicting } = await supabase
      .from('product_aliases')
      .select('brand_id')
      .eq('entity_type', 'brand')
      .eq('raw_text', rawText)
      .maybeSingle()

    if (conflicting && conflicting.brand_id && conflicting.brand_id !== brand.id) {
      continue
    }

    const { error: aliasErr } = await supabase.from('product_aliases').upsert(
      {
        entity_type: 'brand',
        raw_text: rawText,
        brand_id: brand.id,
        product_id: null,
        created_by: user.id,
      },
      { onConflict: 'entity_type,raw_text' }
    )
    if (aliasErr) {
      console.error('createBrand alias upsert error:', aliasErr.message)
    }
  }

  revalidateBrandPaths()
  return brand
}

export async function toggleBrandActive(id: number, isActive: boolean) {
  const { supabase, user } = await requireStaff()

  const { error } = await supabase
    .from('brands')
    .update({ is_active: isActive })
    .eq('id', id)

  if (error) throw new Error(error.message)

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action: 'toggle_active',
    target_table: 'brands',
    target_id: String(id),
    details: { is_active: isActive },
  })

  revalidateBrandPaths()
}

export async function addBrandAlias(brandId: number, rawText: string) {
  const { supabase, user } = await requireStaff()
  const cleaned = cleanSpaces(rawText).toLowerCase()
  if (!cleaned) throw new Error('Вкажіть синонім / аліас бренду')

  const { data: existingAlias } = await supabase
    .from('product_aliases')
    .select('brand_id')
    .eq('entity_type', 'brand')
    .eq('raw_text', cleaned)
    .maybeSingle()

  if (existingAlias && existingAlias.brand_id && existingAlias.brand_id !== brandId) {
    throw new Error(`Синонім «${cleaned}» вже прив’язаний до іншого бренду.`)
  }

  const { error } = await supabase.from('product_aliases').upsert(
    {
      entity_type: 'brand',
      raw_text: cleaned,
      brand_id: brandId,
      product_id: null,
      created_by: user.id,
    },
    { onConflict: 'entity_type,raw_text' }
  )

  if (error) throw new Error(error.message)
  revalidateBrandPaths()
}

export async function deleteBrandAlias(aliasId: number) {
  const { supabase } = await requireStaff()
  const { error } = await supabase.from('product_aliases').delete().eq('id', aliasId)
  if (error) throw new Error(error.message)
  revalidateBrandPaths()
}

export async function deleteBrand(id: number) {
  const { supabase, user } = await requireStaff()

  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('brand_id', id)

  if ((count ?? 0) > 0) {
    throw new Error(`Неможливо видалити: до бренду прив'язано ${count} товар(ів). Вимкніть його замість видалення.`)
  }

  const { error } = await supabase.from('brands').delete().eq('id', id)
  if (error) throw new Error(error.message)

  await supabase.from('admin_audit_log').insert({
    actor_id: user.id,
    action: 'delete',
    target_table: 'brands',
    target_id: String(id),
  })

  revalidateBrandPaths()
}
