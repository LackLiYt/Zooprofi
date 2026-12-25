'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { normalizePhoneE164 } from '@/lib/telegram/phone'

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string }

async function requireUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export async function updatePersonalData(input: {
  first_name: string
  last_name: string
  middle_name: string
  birth_date: string
}): Promise<ActionResult> {
  const userId = await requireUserId()
  if (!userId) return { ok: false, error: 'Увійдіть, щоб редагувати дані' }
  const first = input.first_name.trim()
  const last = input.last_name.trim()
  const middle = input.middle_name.trim()
  const birth = input.birth_date.trim()
  if (!first) return { ok: false, error: 'Поле «Ім’я» обов’язкове.' }
  if (birth && birth > todayIso()) return { ok: false, error: 'Дата народження не може бути в майбутньому.' }

  const supabase = await createClient()
  const full = [first, last].filter(Boolean).join(' ')
  const { error } = await supabase
    .from('profiles')
    .update({
      first_name: first,
      last_name: last || null,
      middle_name: middle || null,
      birth_date: birth || null,
      ...(full ? { full_name: full } : {}),
    })
    .eq('id', userId)
  if (error) return { ok: false, error: error.message }
  revalidatePath('/account')
  return { ok: true }
}

export interface PetInput {
  id?: string
  name: string
  species: string
  breed: string
  gender: string
  birth_date: string
  note: string
}

export async function savePet(input: PetInput): Promise<ActionResult<{ id: string }>> {
  const userId = await requireUserId()
  if (!userId) return { ok: false, error: 'Увійдіть, щоб редагувати улюбленців' }
  if (!input.name.trim()) return { ok: false, error: 'Вкажіть ім’я улюбленця' }
  if (input.birth_date && input.birth_date > todayIso())
    return { ok: false, error: 'Дата народження не може бути в майбутньому' }

  const payload = {
    name: input.name.trim(),
    species: input.species,
    breed: input.breed.trim() || null,
    gender: input.gender || null,
    birth_date: input.birth_date || null,
    details: input.note.trim() ? { note: input.note.trim() } : null,
  }
  const supabase = await createClient()
  if (input.id) {
    const { error } = await supabase
      .from('pets')
      .update(payload)
      .eq('id', input.id)
      .eq('user_id', userId)
    if (error) return { ok: false, error: error.message }
    revalidatePath('/account/pets')
    return { ok: true, data: { id: input.id } }
  }
  const { data, error } = await supabase
    .from('pets')
    .insert({ user_id: userId, ...payload })
    .select('id')
    .single()
  if (error) return { ok: false, error: error.message }
  revalidatePath('/account/pets')
  return { ok: true, data: { id: (data as { id: string }).id } }
}

export async function deletePet(id: string): Promise<ActionResult> {
  const userId = await requireUserId()
  if (!userId) return { ok: false, error: 'Увійдіть, щоб видалити улюбленця' }
  const supabase = await createClient()
  const { error } = await supabase.from('pets').delete().eq('id', id).eq('user_id', userId)
  if (error) return { ok: false, error: error.message }
  revalidatePath('/account/pets')
  return { ok: true }
}

export type PreferenceField =
  | 'telegram_notifications_enabled'
  | 'telegram_promo_opt_in'
  | 'telegram_staff_alerts'
  | 'personal_promo_enabled'

export async function updateProfilePreference(
  field: PreferenceField,
  value: boolean
): Promise<ActionResult> {
  const userId = await requireUserId()
  if (!userId) return { ok: false, error: 'Увійдіть, щоб змінити налаштування' }
  const supabase = await createClient()
  const { error } = await supabase.from('profiles').update({ [field]: value }).eq('id', userId)
  if (error) return { ok: false, error: error.message }
  revalidatePath('/account')
  return { ok: true }
}

export async function updateContactPhone(phone: string): Promise<ActionResult> {
  const userId = await requireUserId()
  if (!userId) return { ok: false, error: 'Увійдіть, щоб редагувати контакти' }
  const normalized = phone.trim() ? normalizePhoneE164(phone) : ''
  if (phone.trim() && !normalized) return { ok: false, error: 'Вкажіть коректний номер телефону (наприклад, +380501234567).' }

  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('profiles')
    .select('phone')
    .eq('id', userId)
    .maybeSingle()
  const next = normalized || null
  const patch: Record<string, unknown> = { phone: next }
  if (next !== (existing?.phone ?? null)) {
    patch.phone_verified_at = null
    patch.phone_verified_via = null
  }
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId)
  if (error) return { ok: false, error: error.message }
  revalidatePath('/account')
  return { ok: true }
}

// Called after Clerk phone verification succeeds; re-verifies ownership server-side via Clerk API.
export async function syncVerifiedPhone(phone: string, via: 'sms' | 'telegram'): Promise<ActionResult> {
  const { auth, clerkClient } = await import('@clerk/nextjs/server')
  const { userId: clerkUserId } = await auth()
  const userId = await requireUserId()
  if (!clerkUserId || !userId) return { ok: false, error: 'Увійдіть, щоб підтвердити номер' }
  const normalized = normalizePhoneE164(phone)
  if (!normalized) return { ok: false, error: 'Некорректний номер' }

  // Never trust client-supplied phone/verified flag: confirm Clerk actually verified this phone.
  const clerk = await clerkClient()
  const clerkUser = await clerk.users.getUser(clerkUserId)
  const verifiedMatch = clerkUser.phoneNumbers.some(
    (p) =>
      normalizePhoneE164(p.phoneNumber) === normalized &&
      p.verification?.status === 'verified'
  )
  if (!verifiedMatch) {
    return { ok: false, error: 'Номер не підтверджено у вашому акаунті.' }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('profiles')
    .update({
      phone: normalized,
      phone_verified_at: new Date().toISOString(),
      phone_verified_via: via === 'telegram' ? 'telegram' : 'sms',
    })
    .eq('id', userId)
  if (error) return { ok: false, error: error.code === '23505' ? 'Цей номер уже підтверджено в іншому акаунті.' : error.message }
  revalidatePath('/account')
  return { ok: true }
}
