import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createTelegramApiClient } from '@/lib/telegram/api'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { hashAuthToken } from '@/lib/telegram/tokens'

const OTP_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5

export async function POST(request: Request) {
  const ip = getClientIp(request)
  if (!rateLimit(`tg-otp-send:ip:${ip}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Забагато спроб. Зачекайте кілька хвилин.' },
      { status: 429 }
    )
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim()
  if (!botToken) {
    return NextResponse.json(
      { error: 'Telegram-бот тимчасово недоступний.' },
      { status: 503 }
    )
  }

  const body = (await request.json().catch(() => ({}))) as { phone?: unknown }
  const normalized =
    typeof body.phone === 'string' ? normalizePhoneE164(body.phone) : null
  if (!normalized) {
    return NextResponse.json(
      { error: 'Вкажіть коректний номер телефону (наприклад, +380501234567).' },
      { status: 400 }
    )
  }

  if (!rateLimit(`tg-otp-send:phone:${normalized}`, 3, 5 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Код уже надсилався. Зачекайте кілька хвилин перед повторною спробою.' },
      { status: 429 }
    )
  }

  const admin = createAdminClient()
  const { data: profile, error: profileErr } = await admin
    .from('profiles')
    .select('id, clerk_user_id, telegram_user_id')
    .eq('phone', normalized)
    .not('phone_verified_at', 'is', null)
    .not('telegram_user_id', 'is', null)
    .maybeSingle()

  if (profileErr) {
    return NextResponse.json({ error: 'Помилка перевірки номера.' }, { status: 500 })
  }

  if (!profile?.telegram_user_id) {
    return NextResponse.json(
      {
        error:
          'Цей номер ще не прив’язаний до нашого Telegram-бота. Натисніть «Продовжити через Telegram» вище, щоб підтвердити номер.',
      },
      { status: 404 }
    )
  }

  if (!profile.clerk_user_id) {
    return NextResponse.json(
      {
        error:
          'Акаунт ще не перенесено на новий вхід. Увійдіть через email або кнопку «Продовжити через Telegram».',
      },
      { status: 409 }
    )
  }

  const otpId = crypto.randomUUID()
  const code = crypto.randomInt(100000, 1000000).toString()
  const codeHash = hashAuthToken(`${otpId}:${normalized}:${code}`)
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString()

  // Invalidate any previous pending login codes for this phone so only the latest works.
  await admin
    .from('sms_otp_codes')
    .update({ status: 'expired' })
    .eq('phone', normalized)
    .eq('purpose', 'login')
    .eq('status', 'pending')

  const { error: insertErr } = await admin.from('sms_otp_codes').insert({
    id: otpId,
    phone: normalized,
    code_hash: codeHash,
    purpose: 'login',
    user_id: profile.id,
    ip_hash: hashAuthToken(ip),
    attempts: 0,
    max_attempts: MAX_ATTEMPTS,
    status: 'pending',
    expires_at: expiresAt,
  })

  if (insertErr) {
    return NextResponse.json({ error: 'Не вдалося згенерувати код.' }, { status: 500 })
  }

  try {
    const api = createTelegramApiClient(botToken)
    await api.sendMessage(
      Number(profile.telegram_user_id),
      `🔐 Код входу до Zooprofi: <b>${code}</b>\n\nДійсний 10 хвилин. Нікому не передавайте цей код.`,
      { parseMode: 'HTML' }
    )
  } catch (err) {
    await admin.from('sms_otp_codes').update({ status: 'expired' }).eq('id', otpId)
    console.error('telegram-otp send error:', err instanceof Error ? err.message : err)
    return NextResponse.json(
      {
        error:
          'Не вдалося надіслати код у Telegram. Переконайтеся, що бот не заблоковано, або увійдіть кнопкою «Продовжити через Telegram».',
      },
      { status: 502 }
    )
  }

  return NextResponse.json({
    ok: true,
    phone: normalized,
    expiresInSeconds: OTP_TTL_MS / 1000,
  })
}
