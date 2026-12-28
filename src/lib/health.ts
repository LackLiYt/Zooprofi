import { timingSafeEqualString } from '@/lib/telegram/tokens'

// Essentials for the storefront and admin API to work at all.
export const HEALTH_REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
] as const

// Integrations that degrade features when missing; listed in the detailed report only.
export const HEALTH_OPTIONAL_ENV = [
  'NEXT_PUBLIC_SITE_URL',
  'CRON_SECRET',
  'WAYFORPAY_MERCHANT_ACCOUNT',
  'WAYFORPAY_SECRET_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_BOT_USERNAME',
  'TELEGRAM_WEBHOOK_SECRET',
  'GOOGLE_PLACES_API_KEY',
] as const

export interface HealthEnvReport {
  ok: boolean
  missingRequired: string[]
  missingOptional: string[]
  warnings: string[]
}

export function inspectHealthEnv(
  env: Record<string, string | undefined> = process.env
): HealthEnvReport {
  const isSet = (key: string) => Boolean(env[key]?.trim())
  const missingRequired = HEALTH_REQUIRED_ENV.filter((key) => !isSet(key))
  const missingOptional = HEALTH_OPTIONAL_ENV.filter((key) => !isSet(key))
  const warnings: string[] = []

  if (!isSet('NEXT_PUBLIC_SITE_URL')) {
    warnings.push('NEXT_PUBLIC_SITE_URL is not set; payment return/webhook URLs use the hardcoded fallback domain')
  } else {
    try {
      if (new URL(env.NEXT_PUBLIC_SITE_URL!.trim()).protocol !== 'https:') {
        warnings.push('NEXT_PUBLIC_SITE_URL is not https')
      }
    } catch {
      warnings.push('NEXT_PUBLIC_SITE_URL is not a valid URL')
    }
  }

  if (Boolean(env.WAYFORPAY_MERCHANT_ACCOUNT?.trim()) !== Boolean(env.WAYFORPAY_SECRET_KEY?.trim())) {
    warnings.push('WayForPay is half-configured: merchant account or secret key is missing')
  }

  return { ok: missingRequired.length === 0, missingRequired, missingOptional, warnings }
}

export function isHealthDetailsAuthorized(
  authorizationHeader: string | null,
  cronSecret: string | undefined
): boolean {
  const secret = cronSecret?.trim()
  if (!secret) return false
  return timingSafeEqualString(authorizationHeader ?? '', `Bearer ${secret}`)
}

export function healthHttpStatus(dbOk: boolean, envOk: boolean): 200 | 503 {
  return dbOk && envOk ? 200 : 503
}
