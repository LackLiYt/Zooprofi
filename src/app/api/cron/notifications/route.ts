import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher'
import { closeStaleSupportTickets } from '@/lib/support/service'
import { timingSafeEqualString } from '@/lib/telegram/tokens'

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization') ?? ''

  if (!cronSecret || !timingSafeEqualString(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient()
  const dispatched = await dispatchPendingNotifications(admin, { limit: 50 })

  // Best-effort cleanup of expired Telegram tokens and inactive support tickets
  const [tokensRes, autoClosedTickets] = await Promise.all([
    admin.rpc('cleanup_expired_telegram_tokens'),
    closeStaleSupportTickets(admin).catch((err) => {
      console.error('closeStaleSupportTickets cron error:', err)
      return 0
    }),
  ])

  if (tokensRes.error) {
    console.error('cleanup_expired_telegram_tokens error:', tokensRes.error.message)
  }

  return NextResponse.json({
    ok: true,
    dispatched,
    cleanup: {
      deleted_telegram_tokens: tokensRes.data ?? 0,
      auto_closed_support_tickets: autoClosedTickets,
    },
  })
}
