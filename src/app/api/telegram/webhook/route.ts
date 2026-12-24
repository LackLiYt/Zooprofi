import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createTelegramApiClient, type TelegramUpdate } from '@/lib/telegram/api'
import { createSupabaseTelegramDeps, handleTelegramUpdate } from '@/lib/telegram/handler'
import { timingSafeEqualString } from '@/lib/telegram/tokens'

export async function POST(request: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET
  const providedSecret = request.headers.get('x-telegram-bot-api-secret-token') ?? ''

  if (!expectedSecret || !timingSafeEqualString(expectedSecret, providedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const update = (await request.json()) as TelegramUpdate
    if (typeof update?.update_id !== 'number' || !Number.isInteger(update.update_id)) {
      return NextResponse.json({ ok: true })
    }

    const admin = createAdminClient()
    const api = createTelegramApiClient()
    const deps = createSupabaseTelegramDeps(admin, api)

    await handleTelegramUpdate(update, deps)
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('telegram webhook error:', err)
    // Always return 200 to prevent Telegram retry storms on non-auth application errors
    return NextResponse.json({ ok: true })
  }
}
