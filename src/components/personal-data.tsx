'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SquarePen } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { speciesLabels } from '@/lib/order-labels'

type Profile = {
  id: string
  full_name: string | null
  first_name: string | null
  last_name: string | null
  middle_name: string | null
  birth_date: string | null
}

type PetSummary = {
  id: string
  name: string | null
  species: string
}

export function PersonalData({
  profile,
  pets = [],
}: {
  profile: Profile
  pets?: PetSummary[]
}) {
  const supabase = createClient()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [firstName, setFirstName] = useState(profile.first_name ?? '')
  const [lastName, setLastName] = useState(profile.last_name ?? '')
  const [middleName, setMiddleName] = useState(profile.middle_name ?? '')
  const [birthDate, setBirthDate] = useState(profile.birth_date ?? '')

  const [draft, setDraft] = useState({
    first_name: firstName,
    last_name: lastName,
    middle_name: middleName,
    birth_date: birthDate,
  })

  function startEdit() {
    setDraft({
      first_name: firstName,
      last_name: lastName,
      middle_name: middleName,
      birth_date: birthDate,
    })
    setError('')
    setEditing(true)
  }

  const todayIso = new Date().toISOString().slice(0, 10)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const cleanFirst = draft.first_name.trim()
    const cleanLast = draft.last_name.trim()
    const cleanMiddle = draft.middle_name.trim()
    const cleanBirth = draft.birth_date.trim()

    if (!cleanFirst) {
      setError('Поле «Ім’я» обов’язкове.')
      return
    }
    if (cleanBirth && cleanBirth > todayIso) {
      setError('Дата народження не може бути в майбутньому.')
      return
    }

    setSaving(true)
    setError('')

    const full = [cleanFirst, cleanLast].filter(Boolean).join(' ').trim()
    const { error: updErr } = await supabase
      .from('profiles')
      .update({
        first_name: cleanFirst,
        last_name: cleanLast || null,
        middle_name: cleanMiddle || null,
        birth_date: cleanBirth || null,
        ...(full ? { full_name: full } : {}),
      })
      .eq('id', profile.id)

    setSaving(false)

    if (updErr) {
      setError(updErr.message)
      return
    }

    setFirstName(cleanFirst)
    setLastName(cleanLast)
    setMiddleName(cleanMiddle)
    setBirthDate(cleanBirth)
    setEditing(false)
    router.refresh()
  }

  const fullNameDisplay =
    [lastName, firstName, middleName].filter(Boolean).join(' ').trim() ||
    profile.full_name?.trim() ||
    '—'

  const birthDateDisplay = birthDate
    ? new Date(`${birthDate}T00:00:00`).toLocaleDateString('uk-UA')
    : 'Не вказано'

  return (
    <section aria-labelledby="personal-data-heading">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="personal-data-heading" className="text-base font-semibold text-foreground">
          Особисті дані
        </h2>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-dark transition-opacity hover:opacity-75"
          >
            <SquarePen size={14} />
            Редагувати
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="max-w-lg space-y-4 rounded-xl border bg-muted/20 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pd-last-name" className="text-xs">
                Прізвище
              </Label>
              <Input
                id="pd-last-name"
                value={draft.last_name}
                onChange={(e) => setDraft((d) => ({ ...d, last_name: e.target.value }))}
                placeholder="Петренко"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pd-first-name" className="text-xs">
                Ім&apos;я *
              </Label>
              <Input
                id="pd-first-name"
                value={draft.first_name}
                onChange={(e) => setDraft((d) => ({ ...d, first_name: e.target.value }))}
                placeholder="Іван"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pd-middle-name" className="text-xs">
                По батькові
              </Label>
              <Input
                id="pd-middle-name"
                value={draft.middle_name}
                onChange={(e) => setDraft((d) => ({ ...d, middle_name: e.target.value }))}
                placeholder="Романович"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pd-birth-date" className="text-xs">
                Дата народження
              </Label>
              <Input
                id="pd-birth-date"
                type="date"
                max={todayIso}
                value={draft.birth_date}
                onChange={(e) => setDraft((d) => ({ ...d, birth_date: e.target.value }))}
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Скасувати
            </Button>
          </div>
        </form>
      ) : (
        <dl className="space-y-3 text-sm">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
            <dt className="text-muted-foreground sm:w-44 sm:shrink-0">ПІБ</dt>
            <dd className="font-medium text-foreground">{fullNameDisplay}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
            <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Дата народження</dt>
            <dd className={birthDate ? 'font-medium text-foreground' : 'text-muted-foreground'}>
              {birthDateDisplay}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
            <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Улюбленці</dt>
            <dd>
              {pets.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">
                    {pets
                      .map((p) =>
                        p.name
                          ? `${p.name} (${speciesLabels[p.species] ?? p.species})`
                          : (speciesLabels[p.species] ?? p.species)
                      )
                      .join(', ')}
                  </span>
                  <Link
                    href="/account/pets"
                    className="text-xs font-medium text-brand-dark underline underline-offset-2 transition-opacity hover:opacity-75"
                  >
                    Керувати
                  </Link>
                </div>
              ) : (
                <Link
                  href="/account/pets"
                  className="text-foreground underline decoration-muted-foreground/50 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand-dark"
                >
                  Додати інформацію про улюбленців
                </Link>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}
