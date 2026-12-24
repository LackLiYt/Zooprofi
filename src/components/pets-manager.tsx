'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ukPlural } from '@/lib/format'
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
  const router = useRouter()
  const supabase = createClient()
  const [pets, setPets] = useState<Pet[]>(initialPets)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const todayIso = new Date().toISOString().slice(0, 10)

  useEffect(() => {
    if (!dialogOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDialogOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dialogOpen])

  function setField(key: keyof FormState, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function openAdd() {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setDialogOpen(true)
  }

  function openEdit(pet: Pet) {
    setEditingId(pet.id)
    setForm({
      name: pet.name,
      species: pet.species,
      breed: pet.breed ?? '',
      gender: pet.gender ?? 'male',
      birth_date: pet.birth_date ?? '',
      note: (pet.details as { note?: string } | null)?.note ?? '',
    })
    setError('')
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Вкажіть ім’я улюбленця')
      return
    }
    if (form.birth_date && form.birth_date > todayIso) {
      setError('Дата народження не може бути в майбутньому')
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

    setDialogOpen(false)
    setForm(emptyForm)
    setSaving(false)
    router.refresh()
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Видалити улюбленця?')) return
    setDeleteError('')
    const { error } = await supabase.from('pets').delete().eq('id', id)
    if (error) {
      setDeleteError(error.message)
      return
    }
    setPets((prev) => prev.filter((p) => p.id !== id))
    router.refresh()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        {pets.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            {pets.length} {ukPlural(pets.length, ['улюбленець', 'улюбленці', 'улюбленців'])}
          </p>
        ) : (
          <span />
        )}
        <Button size="sm" onClick={openAdd}>
          <Plus />
          Додати улюбленця
        </Button>
      </div>

      {deleteError && <p className="text-sm text-red-500">{deleteError}</p>}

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
                    ? ` · нар. ${new Date(`${pet.birth_date}T00:00:00`).toLocaleDateString('uk-UA')}`
                    : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon-sm" variant="ghost" onClick={() => openEdit(pet)} aria-label="Редагувати">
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

      {pets.length === 0 && (
        <p className="py-4 text-center text-sm text-muted-foreground">
          У вас поки немає улюбленців
        </p>
      )}

      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDialogOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-card p-5 shadow-lg ring-1 ring-foreground/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">
              {editingId ? 'Редагувати улюбленця' : 'Додати улюбленця'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {editingId ? 'Оновіть дані улюбленця' : 'Розкажіть трохи про улюбленця'}
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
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
                    items={{ cat: 'Кіт', dog: 'Собака', other: 'Інше' }}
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
                    items={{ male: 'Самець', female: 'Самка' }}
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
                    max={todayIso}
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

              {error && <p className="text-sm text-red-500">{error}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                  Скасувати
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Збереження...' : editingId ? 'Зберегти' : 'Додати'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}