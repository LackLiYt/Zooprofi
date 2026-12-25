'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { ReviewCardItem } from '@/components/review-card'

interface ReviewFormProps {
  productId: number
  authenticated: boolean
  hasExistingReview: boolean
  onCreated?: (review: ReviewCardItem) => void
}

export function ReviewForm({
  productId,
  authenticated,
  hasExistingReview,
  onCreated,
}: ReviewFormProps) {
  const router = useRouter()

  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [pros, setPros] = useState('')
  const [cons, setCons] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (rating < 1) {
      setError('Оберіть оцінку від 1 до 5 зірок')
      return
    }
    setSaving(true)
    setError('')

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          rating,
          comment: comment.trim(),
          pros: pros.trim(),
          cons: cons.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Не вдалося зберегти відгук')
        setSaving(false)
        return
      }

      if (json.review) {
        onCreated?.(json.review as ReviewCardItem)
      }
      setRating(0)
      setComment('')
      setPros('')
      setCons('')
      router.refresh()
    } catch {
      setError('Помилка з’єднання. Спробуйте ще раз.')
    } finally {
      setSaving(false)
    }
  }

  if (!authenticated) {
    return (
      <div className="rounded-lg border p-4">
        <p className="text-sm text-muted-foreground">
          Щоб залишити відгук, увійдіть в акаунт
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link href="/login" />}
          >
            Увійти
          </Button>
          <Button
            size="sm"
            nativeButton={false}
            render={<Link href="/login?tab=signup" />}
          >
            Зареєструватись
          </Button>
        </div>
      </div>
    )
  }

  if (hasExistingReview) {
    return (
      <p className="rounded-lg border p-4 text-sm text-muted-foreground">
        Ви вже залишили відгук — він у списку вище, там його можна редагувати або видалити
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-4">
      <div>
        <p className="mb-1 text-sm font-medium">Ваша оцінка</p>
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(value)}
              aria-label={`${value} з 5 зірок`}
              className="p-0.5 transition-colors"
            >
              <Star
                size={22}
                className={cn(
                  'transition-colors',
                  (hover || rating) >= value
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-muted-foreground'
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <Textarea
        id="review-comment"
        name="comment"
        aria-label="Текст відгуку"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Поділіться враженням про товар..."
        rows={3}
        maxLength={2000}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          id="review-pros"
          name="pros"
          aria-label="Переваги"
          value={pros}
          onChange={(e) => setPros(e.target.value)}
          placeholder="Переваги (опційно)"
          maxLength={500}
        />
        <Input
          id="review-cons"
          name="cons"
          aria-label="Недоліки"
          value={cons}
          onChange={(e) => setCons(e.target.value)}
          placeholder="Недоліки (опційно)"
          maxLength={500}
        />
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <Button type="submit" disabled={saving}>
        {saving ? 'Відправлення...' : 'Залишити відгук'}
      </Button>
    </form>
  )
}
