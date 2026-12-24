import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import {
  buildSmsOtpMessage,
  generateOtpCode,
  hashClientIp,
  hashOtpCode,
  SMS_MAX_ATTEMPTS,
  SMS_MAX_PER_IP_PER_HOUR,
  SMS_MAX_PER_PHONE_PER_HOUR,
  SMS_OTP_TTL_MS,
  SMS_RESEND_COOLDOWN_SEC,
} from '@/lib/sms/otp'
import { getSmsProvider } from '@/lib/sms/providers'

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

export async function POST(request: Request) {
  let body: { phone?: string; purpose?: string }
  try {
    body = (await request.json()) as { phone?: string; purpose?: string }
  } catch {
    return NextResponse.json({ error: 'Некоректний JSON' }, { status: 400 })
  }

  const phone = normalizePhoneE164(body.phone)
  if (!phone) {
    return NextResponse.json(
      { error: 'Введіть коректний номер телефону (наприклад, +380501234567).' },
      { status: 400 }
    )
  }

  const purpose =
    body.purpose === 'verify_phone'
      ? 'verify_phone'
      : body.purpose === 'signup'
        ? 'signup'
        : 'login'

  let userId: string | null = null
  if (purpose === 'verify_phone') {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    userId = user.id
  }

  const admin = createAdminClient()

  // Avoid spending SMS credits when an authenticated user tries to verify a phone owned by another account
  if (purpose === 'verify_phone' && userId) {
    const { data: conflict } = await admin
      .from('profiles')
      .select('id')
      .eq('phone', phone)
      .not('phone_verified_at', 'is', null)
      .neq('id', userId)
      .maybeSingle()

    if (conflict) {
      return NextResponse.json(
        { error: 'Цей номер телефону вже підтверджено в іншому акаунті Zooprofi.' },
        { status: 409 }
      )
    }
  }

  const ipHash = hashClientIp(clientIp(request))
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()

  // 1. Cooldown check (60s since last code for this phone)
  const { data: latest } = await admin
    .from('sms_otp_codes')
    .select('created_at')
    .eq('phone', phone)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latest?.created_at) {
    const elapsedSec = (Date.now() - new Date(latest.created_at).getTime()) / 1000
    if (elapsedSec < SMS_RESEND_COOLDOWN_SEC) {
      const retryAfterSec = Math.ceil(SMS_RESEND_COOLDOWN_SEC - elapsedSec)
      return NextResponse.json(
        {
          error: `Зачекайте ${retryAfterSec} с перед повторною відправкою SMS.`,
          retryAfterSec,
        },
        { status: 429 }
      )
    }
  }

  // 2. Persistent hourly rate limits (phone + IP hash)
  const [{ count: phoneCount }, { count: ipCount }] = await Promise.all([
    admin
      .from('sms_otp_codes')
      .select('id', { count: 'exact', head: true })
      .eq('phone', phone)
      .gte('created_at', hourAgo),
    admin
      .from('sms_otp_codes')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .gte('created_at', hourAgo),
  ])

  if ((phoneCount ?? 0) >= SMS_MAX_PER_PHONE_PER_HOUR) {
    return NextResponse.json(
      { error: 'Перевищено ліміт SMS для цього номера. Спробуйте через годину.' },
      { status: 429 }
    )
  }
  if ((ipCount ?? 0) >= SMS_MAX_PER_IP_PER_HOUR) {
    return NextResponse.json(
      { error: 'Забагато запитів SMS. Спробуйте пізніше.' },
      { status: 429 }
    )
  }

  // 3. Generate hashed OTP and send via configured provider
  let provider
  try {
    provider = getSmsProvider()
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'SMS-провайдер не налаштований' },
      { status: 500 }
    )
  }

  const code = generateOtpCode()
  const codeHash = hashOtpCode(phone, code)
  const expiresAt = new Date(Date.now() + SMS_OTP_TTL_MS).toISOString()

  await admin
    .from('sms_otp_codes')
    .update({ status: 'expired' })
    .eq('phone', phone)
    .eq('status', 'pending')

  const { data: inserted, error: insertErr } = await admin
    .from('sms_otp_codes')
    .insert({
      phone,
      code_hash: codeHash,
      purpose,
      user_id: userId,
      ip_hash: ipHash,
      max_attempts: SMS_MAX_ATTEMPTS,
      expires_at: expiresAt,
      status: 'pending',
    })
    .select('id')
    .single()

  if (insertErr || !inserted) {
    return NextResponse.json({ error: insertErr?.message ?? 'DB error' }, { status: 500 })
  }

  try {
    await provider.sendSms({
      to: phone,
      text: buildSmsOtpMessage(code),
    })
  } catch (err) {
    await admin.from('sms_otp_codes').update({ status: 'expired' }).eq('id', inserted.id)
    console.error('SMS send error:', err)
    return NextResponse.json(
      { error: 'Не вдалося надіслати SMS. Спробуйте ще раз або оберіть Telegram.' },
      { status: 502 }
    )
  }

  // Never leak OTP outside non-production mock driver
  const exposeDevCode = provider.name === 'mock' && process.env.NODE_ENV !== 'production'
  return NextResponse.json({
    ok: true,
    phone,
    provider: provider.name,
    cooldownSec: SMS_RESEND_COOLDOWN_SEC,
    ...(exposeDevCode ? { devCode: code } : {}),
  })
}
