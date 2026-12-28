import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rate-limit'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('addresses')
    .select('id, label, recipient_name, phone, country, region, city, street, postal_code, is_default, updated_at')
    .eq('user_id', user.id)
    .order('is_default', { ascending: false })
    .order('updated_at', { ascending: false })

  if (error) {
    console.error('addresses select error:', error.message)
    return NextResponse.json({ error: 'Не вдалося завантажити адреси' }, { status: 500 })
  }

  return NextResponse.json({ addresses: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`addresses:write:${user.id}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 100) : ''
  const street = typeof body.street === 'string' ? body.street.trim().slice(0, 200) : ''
  if (city.length < 2 || street.length < 2) {
    return NextResponse.json({ error: 'Вкажіть місто та адресу / відділення' }, { status: 400 })
  }

  const isDefault = Boolean(body.is_default)
  if (isDefault) {
    await supabase
      .from('addresses')
      .update({ is_default: false })
      .eq('user_id', user.id)
      .eq('is_default', true)
  }

  const { data, error } = await supabase
    .from('addresses')
    .insert({
      user_id: user.id,
      label: typeof body.label === 'string' ? body.label.trim().slice(0, 60) || null : null,
      recipient_name:
        typeof body.recipient_name === 'string' ? body.recipient_name.trim().slice(0, 120) || null : null,
      phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) || null : null,
      country: typeof body.country === 'string' ? body.country.trim().slice(0, 60) || 'UA' : 'UA',
      region: typeof body.region === 'string' ? body.region.trim().slice(0, 100) || null : null,
      city,
      street,
      postal_code:
        typeof body.postal_code === 'string' ? body.postal_code.trim().slice(0, 20) || null : null,
      is_default: isDefault,
    })
    .select('id, label, recipient_name, phone, country, region, city, street, postal_code, is_default, updated_at')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Не вдалося зберегти адресу' }, { status: 500 })
  }

  return NextResponse.json({ address: data }, { status: 201 })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!rateLimit(`addresses:delete:${user.id}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: 'Забагато запитів. Спробуйте пізніше.' }, { status: 429 })
  }

  const id = new URL(request.url).searchParams.get('id')?.trim()
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  const { error } = await supabase
    .from('addresses')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) {
    return NextResponse.json({ error: 'Не вдалося видалити адресу' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
