import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isWayForPayConfigured } from '@/lib/payment/wayforpay'
import { healthHttpStatus, inspectHealthEnv, isHealthDetailsAuthorized } from '@/lib/health'

export const dynamic = 'force-dynamic'

const DB_TIMEOUT_MS = 3000

async function pingDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now()
  try {
    const admin = createAdminClient()
    const { error } = await admin
      .from('products')
      .select('id', { head: true, count: 'exact' })
      .limit(1)
      .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    return { ok: !error, latencyMs: Date.now() - started }
  } catch {
    return { ok: false, latencyMs: Date.now() - started }
  }
}

export async function GET(request: Request) {
  const [db, env] = await Promise.all([pingDatabase(), Promise.resolve(inspectHealthEnv())])
  const httpStatus = healthHttpStatus(db.ok, env.ok)
  const headers = { 'Cache-Control': 'no-store' }
  const time = new Date().toISOString()

  // Full diagnostics (env names, latencies, warnings) are only for callers with CRON_SECRET.
  if (isHealthDetailsAuthorized(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json(
      {
        status: httpStatus === 200 ? 'ok' : 'error',
        time,
        version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
        env: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? null,
        region: process.env.VERCEL_REGION ?? null,
        checks: {
          db: { status: db.ok ? 'ok' : 'down', latencyMs: db.latencyMs },
          env: {
            status: env.ok ? 'ok' : 'error',
            missingRequired: env.missingRequired,
            missingOptional: env.missingOptional,
            warnings: env.warnings,
          },
          wayforpay: isWayForPayConfigured() ? 'configured' : 'disabled',
        },
      },
      { status: httpStatus, headers }
    )
  }

  return NextResponse.json(
    { status: httpStatus === 200 ? 'ok' : 'error', time, checks: { db: db.ok ? 'ok' : 'down' } },
    { status: httpStatus, headers }
  )
}
