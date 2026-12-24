import { NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashAuthToken } from '@/lib/telegram/tokens'

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')?.trim()
  if (!token || token.length < 16 || token.length > 64) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
  }

  const tokenHash = hashAuthToken(token)
  const ip = getClientIp(request)
  if (
    !rateLimit(`tg-status:ip:${ip}`, 260, 5 * 60 * 1000) ||
    !rateLimit(`tg-status:tok:${tokenHash}`, 220, 10 * 60 * 1000)
  ) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const admin = createAdminClient()
  const { data } = await admin
    .from('telegram_auth_tokens')
    .select('status, expires_at, error_message')
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (!data) {
    return NextResponse.json({ status: 'expired' })
  }

  const isExpired = new Date(data.expires_at).getTime() <= Date.now()
  if (isExpired && (data.status === 'pending' || data.status === 'awaiting_contact')) {
    return NextResponse.json({ status: 'expired' })
  }

  // Intentionally do NOT leak phone, telegram_user_id, or username from status endpoint
  return NextResponse.json({
    status: data.status,
    errorMessage: data.error_message ?? null,
  })
}
