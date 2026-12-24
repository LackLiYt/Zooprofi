'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { User } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function UserNav() {
  const [href, setHref] = useState('/login')

  useEffect(() => {
    const supabase = createClient()

    supabase.auth.getUser().then(({ data }) => {
      setHref(data.user ? '/account' : '/login')
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHref(session?.user ? '/account' : '/login')
    })

    return () => subscription.unsubscribe()
  }, [])

  return (
    <Link
      href={href}
      className="p-1.5 hover:text-text-on-brand/70 dark:hover:text-foreground/70 transition-colors"
      aria-label="Профіль"
      title={href === '/account' ? 'Особистий кабінет' : 'Вхід в акаунт'}
    >
      <User size={20} />
    </Link>
  )
}