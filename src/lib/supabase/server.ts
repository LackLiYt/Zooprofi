import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { cache } from 'react'
import { createAdminClient } from './admin'

export function createPublicClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  )
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type ProfileRow = {
  id: string
  clerk_user_id?: string | null
  full_name: string | null
  first_name: string | null
  last_name: string | null
  phone: string | null
  phone_verified_at: string | null
}

type ClerkSnapshot = {
  externalId: string | null
  primaryEmail: string | null
  primaryPhone: string | null
  verifiedPhone: string | null
  firstName: string | null
  lastName: string | null
}

// shortcut: 30s in-memory snapshot bounds deleted/banned-user detection delay; the Clerk session JWT is still verified by auth() on every request, errors are never cached, cache is per-process and keyed by userId only.
const clerkSnapshotCache = new Map<string, { at: number; value: ClerkSnapshot }>()
const CLERK_SNAPSHOT_TTL_MS = 30_000

async function getClerkSnapshot(userId: string): Promise<ClerkSnapshot | null> {
  const hit = clerkSnapshotCache.get(userId)
  if (hit && Date.now() - hit.at < CLERK_SNAPSHOT_TTL_MS) return hit.value

  const clerk = await clerkClient()
  const u = await clerk.users.getUser(userId).catch(() => null)
  if (!u) return null

  const primaryPhone =
    u.primaryPhoneNumber?.phoneNumber ?? u.phoneNumbers[0]?.phoneNumber ?? null
  const value: ClerkSnapshot = {
    externalId: u.externalId?.trim() || null,
    primaryEmail: u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? null,
    primaryPhone,
    verifiedPhone:
      primaryPhone &&
      (u.primaryPhoneNumber?.verification?.status === 'verified' ||
        u.phoneNumbers.find((p) => p.phoneNumber === primaryPhone)?.verification?.status === 'verified')
        ? primaryPhone
        : null,
    firstName: u.firstName ?? null,
    lastName: u.lastName ?? null,
  }

  if (clerkSnapshotCache.size > 500) {
    const now = Date.now()
    for (const [key, entry] of clerkSnapshotCache) {
      if (now - entry.at >= CLERK_SNAPSHOT_TTL_MS) clerkSnapshotCache.delete(key)
    }
  }
  clerkSnapshotCache.set(userId, { at: Date.now(), value })
  return value
}

const resolveUser = cache(async (): Promise<User | null> => {
  const { userId } = await auth()
  if (!userId) return null

  const clerkUser = await getClerkSnapshot(userId)
  if (!clerkUser) return null

  const supabase = createAdminClient()
  let profile: ProfileRow | null = null

  const { data: byClerk, error: byClerkError } = await supabase
    .from('profiles')
    .select('*')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (byClerkError) {
    // shortcut: pre-migration DB (no clerk_user_id column yet) — resolve only migrated profiles via externalId, otherwise signed-out until migration 19 is applied.
    if (byClerkError.code === '42703' || byClerkError.message.includes('clerk_user_id')) {
      const ext = clerkUser.externalId
      if (!ext || !UUID_RE.test(ext)) return null
      const { data: legacy } = await supabase.from('profiles').select('*').eq('id', ext).maybeSingle()
      if (!legacy) return null
      profile = legacy as ProfileRow
    } else {
      throw new Error(`Failed to resolve profile: ${byClerkError.message}`)
    }
  } else {
    profile = byClerk as ProfileRow | null
  }

  const externalId = clerkUser.externalId
  if (!profile && externalId && UUID_RE.test(externalId)) {
    const { data: byExternal, error: byExternalError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', externalId)
      .maybeSingle()
    if (byExternalError) throw new Error(`Failed to resolve migrated profile: ${byExternalError.message}`)

    if (byExternal) {
      const existing = byExternal as ProfileRow
      if (existing.clerk_user_id && existing.clerk_user_id !== userId) {
        throw new Error('Profile is already linked to another Clerk user')
      }
      const { data: linked, error: linkError } = await supabase
        .from('profiles')
        .update({ clerk_user_id: userId })
        .eq('id', existing.id)
        .select('*')
        .single()
      if (linkError) throw new Error(`Failed to link Clerk user: ${linkError.message}`)
      profile = linked as ProfileRow
    }
  }

  const primaryEmail = clerkUser.primaryEmail
  const primaryPhone = clerkUser.primaryPhone
  const verifiedPhone = clerkUser.verifiedPhone

  if (!profile) {
    const nameParts = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim()
    const insertId = externalId && UUID_RE.test(externalId) ? externalId : undefined
    const now = new Date().toISOString()
    const { data: created, error: createError } = await supabase
      .from('profiles')
      .insert({
        ...(insertId ? { id: insertId } : {}),
        clerk_user_id: userId,
        full_name: nameParts || null,
        first_name: clerkUser.firstName ?? null,
        last_name: clerkUser.lastName ?? null,
        phone: verifiedPhone,
        phone_verified_at: verifiedPhone ? now : null,
        phone_verified_via: verifiedPhone ? 'sms' : null,
      })
      .select('*')
      .single()

    if (createError) {
      // Another concurrent request may have created the profile first.
      const { data: raced } = await supabase
        .from('profiles')
        .select('*')
        .eq('clerk_user_id', userId)
        .maybeSingle()
      if (raced) {
        profile = raced as ProfileRow
      } else if (createError.code === '23505' && verifiedPhone) {
        // Legacy/Telegram profile already owns this verified phone; create profile without phone so login does not hard-crash.
        const { data: createdNoPhone, error: retryErr } = await supabase
          .from('profiles')
          .insert({
            ...(insertId ? { id: insertId } : {}),
            clerk_user_id: userId,
            full_name: nameParts || null,
            first_name: clerkUser.firstName ?? null,
            last_name: clerkUser.lastName ?? null,
          })
          .select('*')
          .single()
        if (retryErr) throw new Error(`Failed to create profile: ${retryErr.message}`)
        profile = createdNoPhone as ProfileRow
      } else {
        throw new Error(`Failed to create profile: ${createError.message}`)
      }
    } else {
      profile = created as ProfileRow
    }
  } else if (verifiedPhone && (!profile.phone || !profile.phone_verified_at)) {
    const now = new Date().toISOString()
    const { data: synced } = await supabase
      .from('profiles')
      .update({
        phone: verifiedPhone,
        phone_verified_at: now,
        phone_verified_via: 'sms',
      })
      .eq('id', profile.id)
      .select('*')
      .maybeSingle()
    if (synced) profile = synced as ProfileRow
  }

  const fullName =
    profile.full_name || [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() || null

  return {
    id: profile.id,
    email: primaryEmail,
    phone: primaryPhone ?? profile.phone ?? '',
    user_metadata: {
      full_name: fullName,
      first_name: profile.first_name ?? clerkUser.firstName ?? null,
      last_name: profile.last_name ?? clerkUser.lastName ?? null,
    },
  } as unknown as User
})

export async function createClient(): Promise<SupabaseClient> {
  const user = await resolveUser()
  const admin = createAdminClient()

  return new Proxy(admin, {
    get(target, prop) {
      if (prop === 'auth') {
        return {
          getUser: async () => ({ data: { user }, error: null }),
        }
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  }) as SupabaseClient
}
