import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  buildTelegramDeepLink,
  generateAuthToken,
  sanitizeNextPath,
  TELEGRAM_TOKEN_TTL_MS,
} from '@/lib/telegram/tokens'

type Purpose = 'login' | 'signup' | 'verify_phone' | 'link_account'

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

export async function POST(request: Request) {
  if (!rateLimit(`tg-session:${clientIp(request)}`, 15, 5 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Забагато спроб. Зачекайте кілька хвилин.' },
      { status: 429 }
    )
  }

  const botUsername = process.env.TELEGRAM_BOT_USERNAME
  if (!botUsername || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: 'Telegram-бот ще не налаштовано (перевірте TELEGRAM_BOT_USERNAME і SUPABASE_SERVICE_ROLE_KEY).' },
      { status: 503 }
    )
  }

  const body = (await request.json().catch(() => ({}))) as {
    purpose?: Purpose
    redirectTo?: string
  }

  const purpose: Purpose =
    body.purpose === 'signup' ||
    body.purpose === 'verify_phone' ||
    body.purpose === 'link_account'
      ? body.purpose
      : 'login'

  const redirectTo = sanitizeNextPath(
    body.redirectTo ?? (purpose === 'verify_phone' || purpose === 'link_account' ? '/account' : '/')
  )

  let userId: string | null = null
  if (purpose === 'verify_phone' || purpose === 'link_account') {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Потрібно увійти в акаунт' }, { status: 401 })
    }
    userId = user.id
  }

  const { raw, hash } = generateAuthToken()
  const expiresAt = new Date(Date.now() + TELEGRAM_TOKEN_TTL_MS).toISOString()

  const admin = createAdminClient()
  const { error } = await admin.from('telegram_auth_tokens').insert({
    token_hash: hash,
    purpose,
    user_id: userId,
    status: 'pending',
    redirect_to: redirectTo,
    expires_at: expiresAt,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    token: raw,
    botUsername: botUsername.replace(/^@/, ''),
    deepLink: buildTelegramDeepLink(botUsername, raw),
    expiresAt,
  })
}
