/**
 * Local development long-polling runner for the Zooprofi Telegram Bot.
 * Runs the EXACT same handleTelegramUpdate() used by /api/telegram/webhook without needing ngrok.
 *
 * Usage: npm run tg:poll
 */
import fs from 'node:fs'
import path from 'node:path'
import { createAdminClient } from '../src/lib/supabase/admin'
import {
  createTelegramApiClient,
  telegramGetUpdates,
  telegramSetMyCommands,
} from '../src/lib/telegram/api'
import { createSupabaseTelegramDeps, handleTelegramUpdate } from '../src/lib/telegram/handler'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return
  const content = fs.readFileSync(envPath, 'utf8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!process.env[key]) process.env[key] = val
  }
}

async function main() {
  loadEnvLocal()
  const botToken = process.env.TELEGRAM_BOT_TOKEN
  if (!botToken) {
    console.error('Missing TELEGRAM_BOT_TOKEN in .env.local')
    process.exit(1)
  }

  const admin = createAdminClient()
  const api = createTelegramApiClient(botToken)
  const deps = createSupabaseTelegramDeps(admin, api)

  try {
    await telegramSetMyCommands(botToken)
    console.log('[tg] bot menu commands synced')
  } catch (err) {
    console.warn('[tg] setMyCommands skipped:', err instanceof Error ? err.message : err)
  }

  console.log('Zooprofi Telegram bot polling started. Press Ctrl+C to stop.')
  let offset: number | undefined

  while (true) {
    try {
      const updates = await telegramGetUpdates({ botToken, offset, timeout: 25 })
      for (const update of updates) {
        offset = update.update_id + 1
        try {
          const res = await handleTelegramUpdate(update, deps)
          console.log(`[tg] update=${update.update_id} handled=${res.handled} reason=${res.reason ?? '-'}`)
        } catch (updateErr) {
          console.error(
            `[tg] update=${update.update_id} error:`,
            updateErr instanceof Error ? updateErr.message : updateErr
          )
        }
      }
    } catch (err) {
      console.error('[tg] poll error:', err instanceof Error ? err.message : err)
      await new Promise((r) => setTimeout(r, 3000))
    }
  }
}

main()
