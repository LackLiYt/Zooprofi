'use client'

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { speciesLabels } from '@/lib/order-labels'

type Pet = {
  id: string
  name: string
  species: string
  breed: string | null
  gender: string | null
  birth_date: string | null
  details: Record<string, unknown> | null
}

type FormState = {
  name: string
  species: string
  breed: string
  gender: string
  birth_date: string
  note: string
}

const emptyForm: FormState = {
  name: '',
  species: 'cat',
  breed: '',
  gender: 'male',
  birth_date: '',
  note: '',
}

const genderLabels: Record<string, string> = {
  male: 'Самець',
  female: 'Самка',
}

export function PetsManager({ initialPets, userId }: { initialPets: Pet[]; userId: string }) {
  const supabase = createClient()
  const [pets, setPets] = useState<Pet[]>(initialPets)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function setField(key: keyof FormState, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Вкажіть ім’я улюбленця')
      return
    }
    setSaving(true)
    setError('')

    const payload = {
      name: form.name.trim(),
      species: form.species,
      breed: form.breed.trim() || null,
      gender: form.gender || null,
      birth_date: form.birth_date || null,
      details: form.note.trim() ? { note: form.note.trim() } : null,
    }

    if (editingId) {
      const { error } = await supabase
        .from('pets')
        .update(payload)
        .eq('id', editingId)
      if (error) {
        setError(error.message)
        setSaving(false)
        return
      }
      setPets((prev) =>
        prev.map((p) => (p.id === editingId ? { ...p, ...payload } : p))
      )
    } else {
      const { data, error } = await supabase
        .from('pets')
        .insert({ user_id: userId, ...payload })
        .select()
        .single()
      if (error) {
        setError(error.message)
        setSaving(false)
        return
      }
      setPets((prev) => [...prev, data as Pet])
    }

    setEditingId(null)
    setForm(emptyForm)
    setSaving(false)
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Видалити улюбленця?')) return
    const { error } = await supabase.from('pets').delete().eq('id', id)
    if (error) {
      setError(error.message)
      return
    }
    setPets((prev) => prev.filter((p) => p.id !== id))
  }

  function startEdit(pet: Pet) {
    setEditingId(pet.id)
    setForm({
      name: pet.name,
      species: pet.species,
      breed: pet.breed ?? '',
      gender: pet.gender ?? 'male',
      birth_date: pet.birth_date ?? '',
      note: (pet.details as { note?: string } | null)?.note ?? '',
    })
  }

  return (
    <div className="space-y-4">
      {pets.length > 0 && (
        <div className="space-y-2">
          {pets.map((pet) => (
            <div
              key={pet.id}
              className="flex items-center justify-between rounded-lg border p-3"
            >
              <div className="min-w-0">
                <p className="font-medium">{pet.name}</p>
                <p className="text-xs text-muted-foreground">
                  {speciesLabels[pet.species] ?? pet.species}
                  {pet.breed ? ` · ${pet.breed}` : ''}
                  {pet.gender ? ` · ${genderLabels[pet.gender] ?? pet.gender}` : ''}
                  {pet.birth_date
                    ? ` · нар. ${new Date(pet.birth_date).toLocaleDateString('uk-UA')}`
                    : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon-sm" variant="ghost" onClick={() => startEdit(pet)} aria-label="Редагувати">
                  <Pencil size={14} />
                </Button>
                <Button size="icon-sm" variant="ghost" onClick={() => handleDelete(pet.id)} aria-label="Видалити">
                  <Trash2 size={14} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-lg border p-4">
        <h2 className="mb-3 text-sm font-semibold">
          {editingId ? 'Редагувати улюбленця' : 'Додати улюбленця'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pet-name">Ім’я</Label>
            <Input
              id="pet-name"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="Барсик"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Вид</Label>
            <Select
              value={form.species}
              onValueChange={(v) => setField('species', v ?? 'cat')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cat">Кіт</SelectItem>
                <SelectItem value="dog">Собака</SelectItem>
                <SelectItem value="other">Інше</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-breed">Порода</Label>
            <Input
              id="pet-breed"
              value={form.breed}
              onChange={(e) => setField('breed', e.target.value)}
              placeholder="Британська"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Стать</Label>
            <Select
              value={form.gender}
              onValueChange={(v) => setField('gender', v ?? 'male')}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="male">Самець</SelectItem>
                <SelectItem value="female">Самка</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-birth">Дата народження</Label>
            <Input
              id="pet-birth"
              type="date"
              value={form.birth_date}
              onChange={(e) => setField('birth_date', e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pet-note">Інші дані</Label>
            <Textarea
              id="pet-note"
              value={form.note}
              onChange={(e) => setField('note', e.target.value)}
              placeholder="Особливості, здоров’я, характер..."
              className="min-h-16"
            />
          </div>
        </div>

        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

        <div className="mt-3 flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Збереження...' : editingId ? 'Зберегти' : 'Додати'}
          </Button>
          {editingId && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditingId(null)
                setForm(emptyForm)
              }}
            >
              Скасувати
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}