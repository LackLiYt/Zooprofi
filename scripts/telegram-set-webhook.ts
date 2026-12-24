/**
 * Registers the Telegram webhook URL for production deployments.
 *
 * Usage:
 *   NEXT_PUBLIC_SITE_URL=https://zooprofi.ua npx tsx scripts/telegram-set-webhook.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { telegramSetMyCommands, telegramSetWebhook } from '../src/lib/telegram/api'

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
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')

  if (!botToken || !secretToken || !siteUrl.startsWith('https://')) {
    console.error(
      'Required: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, and HTTPS NEXT_PUBLIC_SITE_URL'
    )
    process.exit(1)
  }

  const webhookUrl = `${siteUrl}/api/telegram/webhook`
  await telegramSetWebhook({ botToken, url: webhookUrl, secretToken })
  await telegramSetMyCommands(botToken)
  console.log(`Webhook registered and commands synced: ${webhookUrl}`)
}

main()
