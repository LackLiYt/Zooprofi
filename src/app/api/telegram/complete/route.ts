import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensureTelegramAccount } from '@/lib/telegram/service'
import { hashAuthToken, sanitizeNextPath } from '@/lib/telegram/tokens'

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

export async function POST(request: Request) {
  if (!rateLimit(`tg-complete:${clientIp(request)}`, 20, 5 * 60 * 1000)) {
    return NextResponse.json({ error: 'Забагато спроб' }, { status: 429 })
  }

  const body = (await request.json().catch(() => ({}))) as { token?: string }
  const rawToken = body.token?.trim()
  if (!rawToken || rawToken.length < 16 || rawToken.length > 64) {
    return NextResponse.json({ error: 'Некоректний токен' }, { status: 400 })
  }

  const admin = createAdminClient()
  const tokenHash = hashAuthToken(rawToken)

  // Peek first so expired web cookies cannot burn a valid verify_phone token
  const { data: peek } = await admin
    .from('telegram_auth_tokens')
    .select('purpose, user_id, status, consumed_at, expires_at')
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (
    !peek ||
    peek.status !== 'completed' ||
    peek.consumed_at !== null ||
    new Date(peek.expires_at).getTime() <= Date.now()
  ) {
    return NextResponse.json(
      { error: 'Сесія не завершена, прострочена або вже використана.' },
      { status: 400 }
    )
  }

  if (peek.purpose === 'verify_phone' || peek.purpose === 'link_account') {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user || user.id !== peek.user_id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  // Atomic single-use claim prevents replay attacks
  const { data: tokenRow, error: claimErr } = await admin
    .from('telegram_auth_tokens')
    .update({ status: 'consumed', consumed_at: new Date().toISOString() })
    .eq('token_hash', tokenHash)
    .eq('status', 'completed')
    .is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .select(
      'id, purpose, user_id, telegram_user_id, telegram_username, telegram_first_name, telegram_last_name, verified_phone, redirect_to'
    )
    .maybeSingle()

  if (claimErr || !tokenRow) {
    return NextResponse.json(
      { error: 'Сесія не завершена, прострочена або вже використана.' },
      { status: 400 }
    )
  }

  const redirectTo = sanitizeNextPath(tokenRow.redirect_to)

  if (tokenRow.purpose === 'verify_phone' || tokenRow.purpose === 'link_account') {
    return NextResponse.json({
      ok: true,
      redirectTo,
      phone: tokenRow.verified_phone,
      phoneVerifiedAt: new Date().toISOString(),
      phoneVerifiedVia: 'telegram',
      telegramUsername: tokenRow.telegram_username ?? null,
      hasTelegram: Boolean(tokenRow.telegram_user_id),
    })
  }

  if (!tokenRow.telegram_user_id || !tokenRow.verified_phone) {
    return NextResponse.json({ error: 'Неповні дані від Telegram' }, { status: 400 })
  }

  const ensured = await ensureTelegramAccount(admin, {
    telegramUserId: Number(tokenRow.telegram_user_id),
    telegramUsername: tokenRow.telegram_username ?? null,
    firstName: tokenRow.telegram_first_name ?? null,
    lastName: tokenRow.telegram_last_name ?? null,
    verifiedPhone: tokenRow.verified_phone,
  })

  if (!ensured.ok) {
    return NextResponse.json({ error: ensured.error }, { status: 409 })
  }

  // Mint standard Supabase SSR session cookies via server-side one-time magiclink hash
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: ensured.email,
  })

  const hashedToken = linkData?.properties?.hashed_token
  if (linkErr || !hashedToken) {
    return NextResponse.json(
      { error: linkErr?.message ?? 'Не вдалося створити сесію входу' },
      { status: 500 }
    )
  }

  const supabase = await createClient()
  const { error: verifyErr } = await supabase.auth.verifyOtp({
    token_hash: hashedToken,
    type: 'magiclink',
  })

  if (verifyErr) {
    return NextResponse.json({ error: verifyErr.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    redirectTo,
    created: ensured.created,
  })
}
