'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { InlineEditable } from '@/components/inline-editable'

type ContactsProps = {
  userId: string
  email: string
  phone: string | null
}

export function Contacts({ userId, email, phone }: ContactsProps) {
  const supabase = createClient()
  const [emailHint, setEmailHint] = useState('')
  const [currentPhone, setCurrentPhone] = useState(phone ?? '')

  async function savePhone(value: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ phone: value })
      .eq('id', userId)
    if (error) throw new Error(error.message)
    setCurrentPhone(value)
  }

  async function saveEmail(value: string) {
    if (value === email) return
    const { error } = await supabase.auth.updateUser(
      { email: value },
      {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/account`,
      }
    )
    if (error) throw new Error(error.message)
    setEmailHint(
      `На ${value} надіслано лист підтвердження. Перейдіть за посиланням у листі — пошта зміниться.`
    )
  }

  return (
    <div className="divide-y">
      <InlineEditable
        label="Email"
        value={email}
        type="email"
        required
        hint={emailHint || 'Після зміни на нову пошту прийде лист підтвердження'}
        onSave={saveEmail}
      />
      <InlineEditable
        label="Телефон"
        value={currentPhone}
        type="tel"
        placeholder="+380501234567"
        onSave={savePhone}
      />
    </div>
  )
}