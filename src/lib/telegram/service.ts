import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildSyntheticTelegramEmail } from './phone'

export interface TelegramIdentityInput {
  telegramUserId: number
  telegramUsername: string | null
  firstName: string | null
  lastName: string | null
  verifiedPhone: string
}

export interface EnsureAccountResult {
  ok: true
  userId: string
  email: string
  created: boolean
}

export interface EnsureAccountConflict {
  ok: false
  error: string
}

export async function ensureTelegramAccount(
  admin: SupabaseClient,
  identity: TelegramIdentityInput
): Promise<EnsureAccountResult | EnsureAccountConflict> {
  // 1. Existing profile already linked to this Telegram user
  const { data: byTg } = await admin
    .from('profiles')
    .select('id, phone, phone_verified_at')
    .eq('telegram_user_id', identity.telegramUserId)
    .maybeSingle()

  if (byTg?.id) {
    const { data: authUser, error: userErr } = await admin.auth.admin.getUserById(byTg.id)
    if (userErr || !authUser.user?.email) {
      return { ok: false, error: 'Не вдалося знайти обліковий запис для цього Telegram.' }
    }

    // Keep verified phone & username fresh (avoiding unique conflict if changed to someone else's verified phone)
    const { data: phoneTaken } = await admin
      .from('profiles')
      .select('id')
      .eq('phone', identity.verifiedPhone)
      .not('phone_verified_at', 'is', null)
      .neq('id', byTg.id)
      .maybeSingle()

    const profileUpdate: Record<string, unknown> = {
      telegram_username: identity.telegramUsername,
    }
    if (!phoneTaken) {
      profileUpdate.phone = identity.verifiedPhone
      profileUpdate.phone_verified_at = new Date().toISOString()
      profileUpdate.phone_verified_via = 'telegram'
    }

    const { error: updErr } = await admin.from('profiles').update(profileUpdate).eq('id', byTg.id)
    if (updErr) {
      return { ok: false, error: updErr.message }
    }

    return {
      ok: true,
      userId: byTg.id,
      email: authUser.user.email,
      created: false,
    }
  }

  // 2. Do NOT silently hijack an existing account that already verified this phone
  const { data: byVerifiedPhone } = await admin
    .from('profiles')
    .select('id')
    .eq('phone', identity.verifiedPhone)
    .not('phone_verified_at', 'is', null)
    .maybeSingle()

  if (byVerifiedPhone?.id) {
    return {
      ok: false,
      error:
        'Цей номер телефону вже підтверджено в іншому акаунті. Увійдіть через email та привʼяжіть Telegram у розділі «Огляд → Контакти».',
    }
  }

  // 3. Create new Supabase Auth user with synthetic non-deliverable email
  const email = buildSyntheticTelegramEmail(identity.telegramUserId)
  const fullName = [identity.firstName, identity.lastName].filter(Boolean).join(' ').trim() || identity.telegramUsername || 'Клієнт Zooprofi'

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: crypto.randomBytes(32).toString('base64url'),
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      phone: identity.verifiedPhone,
      telegram_user_id: identity.telegramUserId,
    },
  })

  if (createErr || !created.user?.id) {
    // Handle rare race where synthetic email already exists
    if (createErr?.message?.toLowerCase().includes('already')) {
      return { ok: false, error: 'Акаунт із цим Telegram уже існує. Спробуйте увійти ще раз.' }
    }
    return { ok: false, error: createErr?.message ?? 'Не вдалося створити акаунт' }
  }

  const userId = created.user.id

  const { error: profileErr } = await admin.from('profiles').update({
    full_name: fullName,
    first_name: identity.firstName,
    last_name: identity.lastName,
    phone: identity.verifiedPhone,
    phone_verified_at: new Date().toISOString(),
    phone_verified_via: 'telegram',
    telegram_user_id: identity.telegramUserId,
    telegram_username: identity.telegramUsername,
  }).eq('id', userId)

  if (profileErr) {
    // Clean up orphaned auth user so future Telegram login attempts do not fail permanently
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
