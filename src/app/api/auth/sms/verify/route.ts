import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { sanitizeNextPath } from '@/lib/telegram/tokens'
import { hashOtpCode, timingSafeEqualHex } from '@/lib/sms/otp'
import { ensureSmsAccount, linkVerifiedPhoneViaSms } from '@/lib/sms/service'

export async function POST(request: Request) {
  let body: { phone?: string; code?: string; purpose?: string; next?: string }
  try {
    body = (await request.json()) as {
      phone?: string
      code?: string
      purpose?: string
      next?: string
    }
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const phone = normalizePhoneE164(body.phone)
  const code = (body.code ?? '').replace(/\D/g, '').trim()

  if (!phone || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: 'Введіть коректний номер і 6-значний код.' }, { status: 400 })
  }

  const purpose =
    body.purpose === 'verify_phone'
      ? 'verify_phone'
      : body.purpose === 'signup'
        ? 'signup'
        : 'login'

  const redirectTo = sanitizeNextPath(body.next)
  const admin = createAdminClient()

  let sessionUserId: string | null = null
  if (purpose === 'verify_phone') {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    sessionUserId = user.id
  }

  // Fetch latest active pending OTP for this phone and purpose
  let query = admin
    .from('sms_otp_codes')
    .select('id, code_hash, attempts, max_attempts, expires_at, status, user_id')
    .eq('phone', phone)
    .eq('purpose', purpose)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)

  if (purpose === 'verify_phone' && sessionUserId) {
    query = query.eq('user_id', sessionUserId)
  }

  const { data: otp } = await query.maybeSingle()

  if (!otp) {
    return NextResponse.json(
      { error: 'Код не знайдено або термін його дії закінчився. Запросіть новий SMS.' },
      { status: 400 }
    )
  }

  if (otp.attempts >= otp.max_attempts) {
    await admin.from('sms_otp_codes').update({ status: 'blocked' }).eq('id', otp.id)
    return NextResponse.json(
      { error: 'Перевищено кількість спроб. Запросіть новий SMS-код.' },
      { status: 429 }
    )
  }

  const expectedHash = hashOtpCode(phone, code)
  const matches = timingSafeEqualHex(expectedHash, otp.code_hash)

  if (!matches) {
    const { data: failRows, error: failErr } = await admin.rpc('record_sms_otp_failure', {
      p_otp_id: otp.id,
    })

    if (failErr || !Array.isArray(failRows) || failRows.length === 0) {
      return NextResponse.json(
        { error: 'Код уже неактивний або заблокований. Запросіть новий SMS.' },
        { status: 429 }
      )
    }

    const updated = failRows[0] as { attempts: number; max_attempts: number; status: string }
    const left = Math.max(0, updated.max_attempts - updated.attempts)
    return NextResponse.json(
      {
        error:
          left > 0
            ? `Невірний код. Залишилось спроб: ${left}.`
            : 'Невірний код. Код заблоковано — запросіть новий.',
      },
      { status: 400 }
    )
  }

  // Atomic single-use claim prevents replay races
  const { data: claimed } = await admin
    .from('sms_otp_codes')
    .update({ status: 'verified', verified_at: new Date().toISOString() })
    .eq('id', otp.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()

  if (!claimed) {
    return NextResponse.json({ error: 'Цей код уже використано.' }, { status: 400 })
  }

  if (purpose === 'verify_phone' && sessionUserId) {
    const linked = await linkVerifiedPhoneViaSms(admin, sessionUserId, phone)
    if (!linked.ok) {
      return NextResponse.json({ error: linked.error }, { status: 409 })
    }
    return NextResponse.json({
      ok: true,
      phone,
      phoneVerifiedAt: linked.phoneVerifiedAt,
      phoneVerifiedVia: 'sms',
    })
  }

  const ensured = await ensureSmsAccount(admin, phone)
  if (!ensured.ok) {
    return NextResponse.json({ error: ensured.error }, { status: 409 })
  }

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
