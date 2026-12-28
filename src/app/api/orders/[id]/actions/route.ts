import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ERROR_CODES = new Set(['order_not_found', 'not_allowed', 'cannot_cancel', 'cannot_edit'])

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'order_not_found' }, { status: 400 })

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (!rateLimit(`order-actions:${user.id}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: string
    shipping_address?: Record<string, string>
    notes?: string
  }

  const { error } =
    body.action === 'cancel'
      ? await supabase.rpc('cancel_order', { p_order_id: id, p_actor_id: user.id })
      : body.action === 'update'
        ? await supabase.rpc('update_order_details', {
            p_order_id: id,
            p_shipping_address: body.shipping_address ?? {},
            p_notes: body.notes ?? '',
            p_actor_id: user.id,
          })
        : { error: { message: 'not_allowed' } as { message: string } }

  if (error) {
    const code = ERROR_CODES.has(error.message) ? error.message : 'not_allowed'
    return NextResponse.json({ error: code }, { status: code === 'order_not_found' ? 404 : 400 })
  }
  return NextResponse.json({ ok: true })
}
