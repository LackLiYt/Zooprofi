import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { revalidateCatalogPaths } from '@/lib/imports/catalog'
import { timingSafeEqualString } from '@/lib/telegram/tokens'

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization') ?? ''

  if (!cronSecret || !timingSafeEqualString(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: 'Missing Supabase service role configuration' },
      { status: 500 }
    )
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await supabase.rpc('deactivate_expired_promotions')
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  revalidateCatalogPaths()
  return NextResponse.json({ ok: true, result: data })
}
