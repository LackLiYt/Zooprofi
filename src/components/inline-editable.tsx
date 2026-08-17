'use client'

import { useState } from 'react'
import { Pencil, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type InlineEditableProps = {
  label: string
  value: string
  type?: 'text' | 'date' | 'tel' | 'email'
  placeholder?: string
  required?: boolean
  hint?: string
  onSave: (value: string) => Promise<void>
}

export function InlineEditable({
  label,
  value,
  type = 'text',
  placeholder,
  required,
  hint,
  onSave,
}: InlineEditableProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function startEdit() {
    setDraft(value)
    setError('')
    setEditing(true)
  }

  async function handleSave() {
    const next = draft.trim()
    if (required && !next) {
      setError('Це поле обов’язкове')
      return
    }
    setSaving(true)
    try {
      await onSave(next)
      setEditing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Помилка збереження')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        {editing ? (
          <div className="mt-1 flex items-center gap-1.5">
            <Input
              type={type}
              value={draft}
              placeholder={placeholder}
              onChange={(e) => setDraft(e.target.value)}
              className="h-7 w-52 text-sm"
              autoFocus
            />
            <Button size="icon-xs" variant="default" onClick={handleSave} disabled={saving} aria-label="Зберегти">
              <Check />
            </Button>
            <Button size="icon-xs" variant="ghost" onClick={() => setEditing(false)} aria-label="Скасувати">
              <X />
            </Button>
          </div>
        ) : (
          <p className="text-sm font-medium">
            {type === 'date' && value
              ? new Date(value).toLocaleDateString('uk-UA')
              : (value || <span className="text-muted-foreground">—</span>)}
          </p>
        )}
        {hint && !editing && <p className="text-xs text-muted-foreground">{hint}</p>}
        {error && <p className="text-xs text-red-500">{error}</p>}
      </div>
      {!editing && (
        <Button size="icon-sm" variant="ghost" onClick={startEdit} aria-label={`Редагувати ${label}`}>
          <Pencil size={14} />
        </Button>
      )}
    </div>
  )
}