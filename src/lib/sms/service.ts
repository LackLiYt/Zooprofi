import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildSyntheticSmsEmail } from '../telegram/phone'

export interface EnsureSmsAccountResult {
  ok: true
  userId: string
  email: string
  created: boolean
}

export interface SmsAccountConflict {
  ok: false
  error: string
}

export async function ensureSmsAccount(
  admin: SupabaseClient,
  verifiedPhone: string
): Promise<EnsureSmsAccountResult | SmsAccountConflict> {
  // 1. Existing profile with this verified phone -> SIM ownership signs into that account
  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('phone', verifiedPhone)
    .not('phone_verified_at', 'is', null)
    .maybeSingle()

  if (existing?.id) {
    const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(existing.id)
    if (userErr || !authUser.user?.email) {
      return { ok: false, error: 'Не вдалося знайти акаунт для цього номера.' }
    }
    return {
      ok: true,
      userId: existing.id,
      email: authUser.user.email,
      created: false,
    }
  }

  // 2. Otherwise create a fresh account with synthetic non-deliverable email
  const email = buildSyntheticSmsEmail(verifiedPhone)
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: crypto.randomBytes(32).toString('base64url'),
    email_confirm: true,
    user_metadata: {
      phone: verifiedPhone,
      auth_method: 'sms',
    },
  })

  if (createErr || !created.user?.id) {
    if (createErr?.message?.toLowerCase().includes('already')) {
      return { ok: false, error: 'Акаунт із цим номером уже існує. Спробуйте ще раз.' }
    }
    return { ok: false, error: createErr?.message ?? 'Не вдалося створити акаунт' }
  }

  const userId = created.user.id
  const { error: profileErr } = await admin
    .from('profiles')
    .update({
      phone: verifiedPhone,
      phone_verified_at: new Date().toISOString(),
      phone_verified_via: 'sms',
    })
    .eq('id', userId)

  if (profileErr) {
    return { ok: false, error: profileErr.message }
  }

  return {
    ok: true,
    userId,
    email,
    created: true,
  }
}

export async function linkVerifiedPhoneViaSms(
  admin: SupabaseClient,
  userId: string,
  verifiedPhone: string
): Promise<{ ok: true; phoneVerifiedAt: string } | SmsAccountConflict> {
  const { data: conflict } = await admin
    .from('profiles')
    .select('id')
    .eq('phone', verifiedPhone)
    .not('phone_verified_at', 'is', null)
    .neq('id', userId)
    .maybeSingle()

  if (conflict) {
    return {
      ok: false,
      error: 'Цей номер телефону вже підтверджено в іншому акаунті Zooprofi.',
    }
  }

  const phoneVerifiedAt = new Date().toISOString()
  const { error } = await admin
    .from('profiles')
    .update({
      phone: verifiedPhone,
      phone_verified_at: phoneVerifiedAt,
      phone_verified_via: 'sms',
    })
    .eq('id', userId)

  if (error) {
    return { ok: false, error: error.message }
  }

  return { ok: true, phoneVerifiedAt }
}
