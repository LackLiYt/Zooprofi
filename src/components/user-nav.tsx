import Link from 'next/link'
import { User } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

export default async function UserNav() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const href = user ? '/account' : '/login'

  return (
    <Link
      href={href}
      className="p-1.5 hover:text-text-on-brand/70 transition-colors"
      aria-label="Профіль"
    >
      <User size={20} />
    </Link>
  )
}