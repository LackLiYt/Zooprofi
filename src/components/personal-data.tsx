'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { InlineEditable } from '@/components/inline-editable'
import { Button } from '@/components/ui/button'

type Profile = {
  id: string
  first_name: string | null
  last_name: string | null
  middle_name: string | null
  birth_date: string | null
}

export function PersonalData({ profile }: { profile: Profile }) {
  const supabase = createClient()
  const [firstName, setFirstName] = useState(profile.first_name ?? '')
  const [lastName, setLastName] = useState(profile.last_name ?? '')
  const [middleName, setMiddleName] = useState(profile.middle_name ?? '')
  const [birthDate, setBirthDate] = useState(profile.birth_date ?? '')
  const [expanded, setExpanded] = useState(false)

  async function saveField(column: string, value: string) {
    const updates: Record<string, string> = { [column]: value }
    if (column === 'first_name') {
      setFirstName(value)
      const full = [value, lastName].filter(Boolean).join(' ').trim()
      if (full) updates.full_name = full
    }
    if (column === 'last_name') {
      setLastName(value)
      const full = [firstName, value].filter(Boolean).join(' ').trim()
      if (full) updates.full_name = full
    }
    if (column === 'middle_name') setMiddleName(value)
    if (column === 'birth_date') setBirthDate(value)

    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', profile.id)

    if (error) throw new Error(error.message)
  }

  return (
    <div>
      <div className="divide-y">
        <InlineEditable
          label="Ім’я"
          value={firstName}
          required
          placeholder="Ім’я"
          onSave={(v) => saveField('first_name', v)}
        />
        {expanded && (
          <>
            <InlineEditable
              label="Прізвище"
              value={lastName}
              placeholder="Прізвище"
              onSave={(v) => saveField('last_name', v)}
            />
            <InlineEditable
              label="По батькові"
              value={middleName}
              placeholder="По батькові"
              onSave={(v) => saveField('middle_name', v)}
            />
            <InlineEditable
              label="Дата народження"
              value={birthDate}
              type="date"
              onSave={(v) => saveField('birth_date', v)}
            />
          </>
        )}
      </div>
      <Button
        variant="link"
        size="sm"
        className="mt-1 px-0 text-xs"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {expanded ? 'Згорнути' : 'Детальніше'}
      </Button>
    </div>
  )
}