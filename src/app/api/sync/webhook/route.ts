import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'

// Graph API webhook endpoint for Excel file change notifications
// Called by Microsoft Graph when the Excel file is modified

export async function POST(request: Request) {
  const body = await request.json()

  // Validate clientState to prevent spoofed requests
  const clientState = request.headers.get('x-client-state')
  if (clientState !== process.env.WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Graph sends a validation token in the initial subscription creation
  const validationToken = new URL(request.url).searchParams.get('validationToken')
  if (validationToken) {
    return new NextResponse(validationToken, {
      headers: { 'Content-Type': 'text/plain' },
    })
  }

  // Queue sync — actual sync should happen async to avoid webhook timeout
  const { value: notifications } = body
  if (notifications?.length) {
    // Trigger sync (via queue or direct execution)
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/sync-excel-inbound`, {
      method: 'POST',
    }).catch(console.error)

    // Excel changed — refresh catalog caches (stale-while-revalidate)
    revalidatePath('/')
    revalidatePath('/products/[slug]', 'page')
    revalidatePath('/categories/[slug]', 'page')
    revalidatePath('/search')
  }

  return NextResponse.json({ received: true })
}
