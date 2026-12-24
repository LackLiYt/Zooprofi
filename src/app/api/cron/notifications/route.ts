import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher'

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization')

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient()
  const dispatched = await dispatchPendingNotifications(admin, { limit: 50 })

  // Best-effort cleanup of expired Telegram tokens and SMS OTPs
  const [{ data: deletedTokens }, { data: deletedOtps }] = await Promise.all([
    admin.rpc('cleanup_expired_telegram_tokens'),
    admin.rpc('cleanup_expired_sms_otps'),
  ])

  return NextResponse.json({
    ok: true,
    dispatched,
    cleanup: {
      deleted_telegram_tokens: deletedTokens ?? 0,
      deleted_sms_otps: deletedOtps ?? 0,
    },
  })
}
