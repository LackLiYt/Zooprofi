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

async function findAuthUserByEmail(
  admin: SupabaseClient,
  email: string
): Promise<{ id: string; email: string } | null> {
  let page = 1
  const perPage = 200
  const target = email.toLowerCase()
  while (page <= 20) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error || !data?.users?.length) return null
    const match = data.users.find((u) => u.email?.toLowerCase() === target)
    if (match && match.email) return { id: match.id, email: match.email }
    if (data.users.length < perPage) return null
    page += 1
  }
  return null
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

  // 2. Create fresh account with synthetic non-deliverable email (recover cleanly if email already exists)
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
      // Recover SMS user who edited their phone (clearing phone_verified_at) instead of locking them out
      const existingAuth = await findAuthUserByEmail(admin, email)
      if (existingAuth) {
        const { error: relinkErr } = await admin
          .from('profiles')
          .update({
            phone: verifiedPhone,
            phone_verified_at: new Date().toISOString(),
            phone_verified_via: 'sms',
          })
          .eq('id', existingAuth.id)
        if (!relinkErr) {
          return {
            ok: true,
            userId: existingAuth.id,
            email: existingAuth.email,
            created: false,
          }
        }
      }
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
    // Clean up orphaned auth.users row so subsequent login attempts are not permanently blocked
    await admin.auth.admin.deleteUser(userId).catch(() => {})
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
