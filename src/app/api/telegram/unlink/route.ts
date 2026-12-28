import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isSyntheticTelegramEmail } from '@/lib/telegram/phone'

export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (isSyntheticTelegramEmail(user.email)) {
    return NextResponse.json(
      { error: 'Спершу вкажіть реальний email, щоб не втратити доступ до акаунта.' },
      { status: 400 }
    )
  }

  const admin = createAdminClient()
  const { error } = await admin
    .from('profiles')
    .update({
      telegram_user_id: null,
      telegram_username: null,
    })
    .eq('id', user.id)

  if (error) {
    console.error('telegram/unlink error:', error.message)
    return NextResponse.json({ error: 'Не вдалося відв’язати Telegram. Спробуйте пізніше.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
