import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher'
import { timingSafeEqualString } from '@/lib/telegram/tokens'

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization') ?? ''

  if (!cronSecret || !timingSafeEqualString(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient()
  const dispatched = await dispatchPendingNotifications(admin, { limit: 50 })

  // Best-effort cleanup of expired Telegram tokens and SMS OTPs
  const [tokensRes, otpsRes] = await Promise.all([
    admin.rpc('cleanup_expired_telegram_tokens'),
    admin.rpc('cleanup_expired_sms_otps'),
  ])

  if (tokensRes.error) {
    console.error('cleanup_expired_telegram_tokens error:', tokensRes.error.message)
  }
  if (otpsRes.error) {
    console.error('cleanup_expired_sms_otps error:', otpsRes.error.message)
  }

  return NextResponse.json({
    ok: true,
    dispatched,
    cleanup: {
      deleted_telegram_tokens: tokensRes.data ?? 0,
      deleted_sms_otps: otpsRes.data ?? 0,
    },
  })
}
