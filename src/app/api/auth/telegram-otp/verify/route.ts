import { NextResponse } from 'next/server'
import { clerkClient } from '@clerk/nextjs/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { hashAuthToken, sanitizeNextPath, timingSafeEqualString } from '@/lib/telegram/tokens'

export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`tg-otp-verify:ip:${ip}`, 15, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Забагато спроб. Зачекайте кілька хвилин.' },
      { status: 429 }
    )
  }

  const body = (await request.json().catch(() => ({}))) as {
    phone?: unknown
    code?: unknown
    redirectTo?: unknown
  }

  const normalized =
    typeof body.phone === 'string' ? normalizePhoneE164(body.phone) : null
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : ''

  if (!normalized || !/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { error: 'Вкажіть коректний номер телефону та 6-значний код.' },
      { status: 400 }
    )
  }

  if (!rateLimit(`tg-otp-verify:phone:${normalized}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Забагато спроб для цього номера. Зачекайте кілька хвилин.' },
      { status: 429 }
    )
  }

  const admin = createAdminClient()
  const { data: otp } = await admin
    .from('sms_otp_codes')
    .select('id, user_id, code_hash, status, expires_at')
    .eq('phone', normalized)
    .eq('purpose', 'login')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!otp) {
    return NextResponse.json(
      { error: 'Активний код не знайдено. Запросіть новий код.' },
      { status: 400 }
    )
  }

  if (new Date(otp.expires_at).getTime() <= Date.now()) {
    await admin.from('sms_otp_codes').update({ status: 'expired' }).eq('id', otp.id)
    return NextResponse.json(
      { error: 'Термін дії коду минув. Запросіть новий код.' },
      { status: 400 }
    )
  }

  const expectedHash = hashAuthToken(`${otp.id}:${normalized}:${code}`)
  if (!timingSafeEqualString(expectedHash, otp.code_hash)) {
    const { data: failRows } = await admin.rpc('record_sms_otp_failure', { p_otp_id: otp.id })
    const row = Array.isArray(failRows) ? failRows[0] : failRows
    if (row?.status === 'blocked') {
      return NextResponse.json(
        { error: 'Забагато невдалих спроб. Запросіть новий код.' },
        { status: 429 }
      )
    }
    const left =
      typeof row?.max_attempts === 'number' && typeof row?.attempts === 'number'
        ? Math.max(0, row.max_attempts - row.attempts)
        : null
    return NextResponse.json(
      { error: left !== null ? `Невірний код. Залишилось спроб: ${left}.` : 'Невірний код.' },
      { status: 400 }
    )
  }

  // Atomic single-use claim prevents replay attacks.
  const { data: claimed } = await admin
    .from('sms_otp_codes')
    .update({ status: 'verified', verified_at: new Date().toISOString() })
    .eq('id', otp.id)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .select('user_id')
    .maybeSingle()

  if (!claimed?.user_id) {
    return NextResponse.json(
      { error: 'Код уже використано або він прострочений.' },
      { status: 400 }
    )
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('clerk_user_id')
    .eq('id', claimed.user_id)
    .maybeSingle()

  if (!profile?.clerk_user_id) {
    return NextResponse.json(
      { error: 'Не вдалося знайти обліковий запис для цього номера.' },
      { status: 409 }
    )
  }

  const clerk = await clerkClient()
  const ticket = await clerk.signInTokens
    .createSignInToken({ userId: profile.clerk_user_id, expiresInSeconds: 600 })
    .catch(() => null)

  if (!ticket?.token) {
    return NextResponse.json(
      { error: 'Не вдалося створити сесію входу.' },
      { status: 500 }
    )
  }

  return NextResponse.json({
    ok: true,
    ticket: ticket.token,
    redirectTo: sanitizeNextPath(typeof body.redirectTo === 'string' ? body.redirectTo : '/'),
  })
}
