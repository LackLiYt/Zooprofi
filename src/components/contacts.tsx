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
  const [currentEmail, setCurrentEmail] = useState(email)

  async function savePhone(value: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ phone: value })
      .eq('id', userId)
    if (error) throw new Error(error.message)
  }

  async function saveEmail(value: string) {
    const { error } = await supabase.auth.updateUser({ email: value })
    if (error) throw new Error(error.message)
    setCurrentEmail(value)
  }

  return (
    <div className="divide-y">
      <InlineEditable
        label="Email"
        value={currentEmail}
        type="email"
        required
        hint="Після зміни на нову пошту прийде підтвердження"
        onSave={saveEmail}
      />
      <InlineEditable
        label="Телефон"
        value={phone ?? ''}
        type="tel"
        placeholder="+380501234567"
        onSave={savePhone}
      />
    </div>
  )
}