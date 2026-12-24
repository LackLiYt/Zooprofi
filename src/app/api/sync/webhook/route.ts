import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { timingSafeEqualString } from '@/lib/telegram/tokens'

// Graph API webhook endpoint for Excel file change notifications
// Called by Microsoft Graph when the Excel file is modified

export async function POST(request: Request) {
  // 1. Microsoft Graph initial subscription handshake sends ?validationToken=... with an empty body
  const validationToken = new URL(request.url).searchParams.get('validationToken')
  if (validationToken !== null) {
    if (validationToken.length === 0 || validationToken.length > 512) {
      return NextResponse.json({ error: 'Invalid validationToken' }, { status: 400 })
    }
    return new NextResponse(validationToken, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }

  // 2. Require a non-empty WEBHOOK_SECRET
  const secret = process.env.WEBHOOK_SECRET?.trim()
  if (!secret) {
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 })
  }

  let body: { value?: Array<{ clientState?: unknown }> }
  try {
    body = (await request.json()) as { value?: Array<{ clientState?: unknown }> }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const notifications = Array.isArray(body?.value) ? body.value : []

  // Validate secret either via header (legacy/custom caller) or Microsoft Graph body.value[].clientState
  const headerState = request.headers.get('x-client-state')
  const headerValid = typeof headerState === 'string' && timingSafeEqualString(headerState, secret)
  const graphValid =
    notifications.length > 0 &&
    notifications.every(
      (n) => typeof n?.clientState === 'string' && timingSafeEqualString(n.clientState, secret)
    )

  if (!headerValid && !graphValid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (notifications.length > 0) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (supabaseUrl && serviceKey) {
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/sync-excel-inbound`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
          },
        })
        if (!res.ok) {
          console.error('sync-excel-inbound error:', res.status)
        }
      } catch (err) {
        console.error('sync-excel-inbound fetch failed:', err)
      }
    }

    revalidatePath('/')
    revalidatePath('/products/[slug]', 'page')
    revalidatePath('/categories/[slug]', 'page')
    revalidatePath('/search')
  }

  return NextResponse.json({ received: true })
}
