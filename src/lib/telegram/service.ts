import type { SupabaseClient } from '@supabase/supabase-js'
import { clerkClient } from '@clerk/nextjs/server'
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
  clerkUserId: string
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
  const clerk = await clerkClient()

  // 1. Existing profile already linked to this Telegram user
  const { data: byTg } = await admin
    .from('profiles')
    .select('id, clerk_user_id, phone, phone_verified_at, telegram_username')
    .eq('telegram_user_id', identity.telegramUserId)
    .maybeSingle()

  if (byTg?.id) {
    const clerkUserId = (byTg as { clerk_user_id?: string | null }).clerk_user_id
    if (!clerkUserId) {
      return { ok: false, error: 'Не вдалося знайти обліковий запис для цього Telegram.' }
    }

    const needsPhoneSync =
      byTg.phone !== identity.verifiedPhone || !byTg.phone_verified_at
    const needsUsernameSync =
      (byTg.telegram_username ?? null) !== (identity.telegramUsername ?? null)

    if (needsPhoneSync || needsUsernameSync) {
      const profileUpdate: Record<string, unknown> = {}
      if (needsUsernameSync) profileUpdate.telegram_username = identity.telegramUsername

      if (needsPhoneSync) {
        const { data: phoneTaken } = await admin
          .from('profiles')
          .select('id')
          .eq('phone', identity.verifiedPhone)
          .not('phone_verified_at', 'is', null)
          .neq('id', byTg.id)
          .maybeSingle()

        if (!phoneTaken) {
          profileUpdate.phone = identity.verifiedPhone
          profileUpdate.phone_verified_at = new Date().toISOString()
          profileUpdate.phone_verified_via = 'telegram'
        }
      }

      if (Object.keys(profileUpdate).length > 0) {
        const { error: updErr } = await admin.from('profiles').update(profileUpdate).eq('id', byTg.id)
        if (updErr) return { ok: false, error: updErr.message }
      }
    }

    return {
      ok: true,
      userId: byTg.id,
      clerkUserId,
      email: buildSyntheticTelegramEmail(identity.telegramUserId),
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

  // 3. Create profile row first so its UUID can become the Clerk externalId
  const email = buildSyntheticTelegramEmail(identity.telegramUserId)
  const fullName =
    [identity.firstName, identity.lastName].filter(Boolean).join(' ').trim() ||
    identity.telegramUsername ||
    'Клієнт Zooprofi'

  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .insert({
      full_name: fullName,
      first_name: identity.firstName,
      last_name: identity.lastName,
      phone: identity.verifiedPhone,
      phone_verified_at: new Date().toISOString(),
      phone_verified_via: 'telegram',
      telegram_user_id: identity.telegramUserId,
      telegram_username: identity.telegramUsername,
    })
    .select('id')
    .single()

  if (profileErr || !profile?.id) {
    return { ok: false, error: profileErr?.message ?? 'Не вдалося створити акаунт' }
  }
  const userId = profile.id as string

  let clerkUserId: string
  try {
    const created = await clerk.users.createUser({
      emailAddress: [email],
      firstName: identity.firstName ?? undefined,
      lastName: identity.lastName ?? undefined,
      externalId: userId,
      skipPasswordRequirement: true,
      publicMetadata: { telegram_user_id: identity.telegramUserId },
    })
    clerkUserId = created.id
  } catch (err) {
    await admin.from('profiles').delete().eq('id', userId)
    const message = err instanceof Error ? err.message : 'Не вдалося створити акаунт'
    if (message.toLowerCase().includes('already') || message.toLowerCase().includes('exists')) {
      return { ok: false, error: 'Акаунт із цим Telegram уже існує. Спробуйте увійти ще раз.' }
    }
    return { ok: false, error: message }
  }

  const { error: linkErr } = await admin
    .from('profiles')
    .update({ clerk_user_id: clerkUserId })
    .eq('id', userId)
  if (linkErr) {
    await clerk.users.deleteUser(clerkUserId).catch(() => {})
    await admin.from('profiles').delete().eq('id', userId)
    return { ok: false, error: linkErr.message }
  }

  return { ok: true, userId, clerkUserId, email, created: true }
}
