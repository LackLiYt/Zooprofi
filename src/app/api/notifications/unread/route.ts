import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ unread: 0 }, { headers: NO_STORE })
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('notifications_read_at')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError || !profile?.notifications_read_at) {
    return NextResponse.json({ unread: 0 }, { headers: NO_STORE })
  }

  const { count, error } = await supabase
    .from('notification_log')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_user_id', user.id)
    .neq('status', 'skipped')
    .gt('created_at', profile.notifications_read_at)

  if (error) {
    return NextResponse.json({ unread: 0 }, { headers: NO_STORE })
  }

  return NextResponse.json({ unread: count ?? 0 }, { headers: NO_STORE })
}

export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`notifications-read:${user.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const { error } = await supabase
    .from('profiles')
    .update({ notifications_read_at: new Date().toISOString() })
    .eq('id', user.id)

  if (error) {
    return NextResponse.json({ error: 'Не вдалося оновити статус прочитання' }, { status: 500 })
  }

  return NextResponse.json({ unread: 0 }, { headers: NO_STORE })
}
