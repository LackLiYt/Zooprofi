'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Tag, Plus, X } from 'lucide-react'
import { issuePersonalPromoCode, updateUserPromoTags } from '@/lib/admin/actions'
import { kyivEndOfDayFromInput } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface UserPromoControlsProps {
  userId: string
  userName: string
  personalPromoEnabled: boolean
  initialTags: string[]
}

export function UserPromoControls({
  userId,
  userName,
  personalPromoEnabled,
  initialTags,
}: UserPromoControlsProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'tags' | 'promo'>('tags')
  const [tagsText, setTagsText] = useState(initialTags.join(', '))
  const [code, setCode] = useState('')
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent')
  const [discountValue, setDiscountValue] = useState('10')
  const [minOrder, setMinOrder] = useState('')
  const [expiresDate, setExpiresDate] = useState('')
  const [description, setDescription] = useState('Персональна знижка для вас')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function openModal() {
    setTagsText(initialTags.join(', '))
    setError('')
    setSuccess('')
    setOpen(true)
  }

  async function handleSaveTags(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const tags = tagsText
        .split(/[,;\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await updateUserPromoTags(userId, tags)
      setSuccess('Теги збережено')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка збереження')
    } finally {
      setBusy(false)
    }
  }

  async function handleIssuePromo(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const res = await issuePersonalPromoCode({
        userId,
        code,
        discountType,
        discountValue: Number(discountValue),
        minOrderTotal: minOrder.trim() ? Number(minOrder) : null,
        expiresAt: expiresDate ? kyivEndOfDayFromInput(expiresDate) : null,
        description,
      })
      setSuccess(`Видано промокод ${res.code}`)
      setCode('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка створення промокоду')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant={personalPromoEnabled ? 'outline' : 'secondary'}
          className={
            personalPromoEnabled
              ? 'border-brand/50 bg-brand-light/30 text-[10px] text-foreground'
              : 'text-[10px]'
          }
        >
          {personalPromoEnabled ? 'Увімкнено' : 'Вимкнено'}
        </Badge>
        {initialTags.map((tag) => (
          <Badge key={tag} variant="outline" className="text-[10px]">
            {tag}
          </Badge>
        ))}
        <Button type="button" size="xs" variant="ghost" onClick={openModal} className="gap-1">
          <Plus size={12} />
          Акції
        </Button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag size={16} className="text-brand-dark" />
                <h2 className="text-base font-semibold">Персональні акції: {userName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Закрити"
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              <Button
                type="button"
                size="xs"
                variant={tab === 'tags' ? 'default' : 'outline'}
                onClick={() => {
                  setTab('tags')
                  setError('')
                  setSuccess('')
                }}
              >
                Сегменти (теги)
              </Button>
              <Button
                type="button"
                size="xs"
                variant={tab === 'promo' ? 'default' : 'outline'}
                onClick={() => {
                  setTab('promo')
                  setError('')
                  setSuccess('')
                }}
              >
                Видати промокод
              </Button>
            </div>

            {tab === 'tags' ? (
              <form onSubmit={handleSaveTags} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`tags-${userId}`} className="text-xs">
                    Теги через кому (наприклад: vip, birthday, cat_owner)
                  </Label>
                  <Input
                    id={`tags-${userId}`}
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="vip, cat_owner"
                  />
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
                {success && <p className="text-xs text-emerald-600">{success}</p>}
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
                    Закрити
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busy}
                    className="bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
                  >
                    {busy ? 'Збереження...' : 'Зберегти теги'}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleIssuePromo} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`code-${userId}`} className="text-xs">
                    Промокод (одноразовий для цього клієнта)
                  </Label>
                  <Input
                    id={`code-${userId}`}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="VIP10"
                    className="font-mono uppercase"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`dtype-${userId}`} className="text-xs">
                      Тип знижки
                    </Label>
                    <select
                      id={`dtype-${userId}`}
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
                      className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                    >
                      <option value="percent">Відсоток (%)</option>
                      <option value="fixed">Фіксована (₴)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`dval-${userId}`} className="text-xs">
                      Значення
                    </Label>
                    <Input
                      id={`dval-${userId}`}
                      type="number"
                      min="1"
                      step="1"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`min-${userId}`} className="text-xs">
                      Мін. сума (₴)
                    </Label>
                    <Input
                      id={`min-${userId}`}
                      type="number"
                      min="0"
                      value={minOrder}
                      onChange={(e) => setMinOrder(e.target.value)}
                      placeholder="500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`exp-${userId}`} className="text-xs">
                      Діє до
                    </Label>
                    <Input
                      id={`exp-${userId}`}
                      type="date"
                      value={expiresDate}
                      onChange={(e) => setExpiresDate(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`desc-${userId}`} className="text-xs">
                    Опис для клієнта
                  </Label>
                  <Input
                    id={`desc-${userId}`}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                {error && <p className="text-xs text-destructive">{error}</p>}
                {success && <p className="text-xs text-emerald-600">{success}</p>}
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
                    Закрити
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busy}
                    className="bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
                  >
                    {busy ? 'Створення...' : 'Видати промокод'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
