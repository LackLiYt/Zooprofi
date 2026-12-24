import { NextResponse } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashAuthToken } from '@/lib/telegram/tokens'

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

export async function GET(request: Request) {
  if (!rateLimit(`tg-status:${clientIp(request)}`, 90, 5 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const token = new URL(request.url).searchParams.get('token')?.trim()
  if (!token || token.length < 16 || token.length > 64) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data } = await admin
    .from('telegram_auth_tokens')
    .select('status, expires_at, error_message')
    .eq('token_hash', hashAuthToken(token))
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
