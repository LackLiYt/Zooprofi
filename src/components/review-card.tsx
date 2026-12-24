'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatKyivDate } from '@/lib/format'

export interface ReviewCardItem {
  id: number
  rating: number
  comment: string | null
  is_edited: boolean
  created_at: string
  author_name: string | null
  user?: { full_name: string | null } | null
  product?: { id: number; name: string; slug: string } | null
}

interface ReviewCardProps {
  review: ReviewCardItem
  isMine?: boolean
  onUpdated?: (updated: ReviewCardItem) => void
  onDeleted?: (reviewId: number) => void
}

export function ReviewCard({
  review,
  isMine = false,
  onUpdated,
  onDeleted,
}: ReviewCardProps) {
  const router = useRouter()

  const [editing, setEditing] = useState(false)
  const [commentText, setCommentText] = useState(review.comment ?? '')
  const [isEdited, setIsEdited] = useState(review.is_edited)
  const [draft, setDraft] = useState(review.comment ?? '')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleted, setDeleted] = useState(false)

  if (deleted) return null

  const displayName =
    review.author_name && !review.author_name.includes('@')
      ? review.author_name
      : review.user?.full_name && !review.user.full_name.includes('@')
        ? review.user.full_name
        : 'Покупець'

  async function handleSave() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: review.id, comment: draft }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Не вдалося оновити відгук')
        setBusy(false)
        return
      }
      const nextComment = json.review?.comment ?? (draft.trim() || null)
      setCommentText(nextComment ?? '')
      setIsEdited(true)
      setEditing(false)
      onUpdated?.({ ...review, comment: nextComment, is_edited: true })
      router.refresh()
    } catch {
      setError('Помилка з’єднання. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/reviews?id=${review.id}`, {
        method: 'DELETE',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Не вдалося видалити відгук')
        setBusy(false)
        return
      }
      setDeleted(true)
      onDeleted?.(review.id)
      router.refresh()
    } catch {
      setError('Помилка з’єднання. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-medium">{displayName}</span>
        <span className="text-sm text-amber-500" aria-label={`Оцінка ${review.rating} з 5`}>
          {'★'.repeat(review.rating)}
          {'☆'.repeat(5 - review.rating)}
        </span>
        {isEdited && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            редаговано
          </span>
        )}
        <span className="text-xs text-muted-foreground">
          {formatKyivDate(review.created_at)}
        </span>
        {review.product && (
          <Link
            href={`/products/${review.product.slug}`}
            className="text-xs text-primary hover:underline"
          >
            {review.product.name}
          </Link>
        )}
        {isMine && (
          <span className="ml-auto flex items-center gap-1">
            {!editing && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setDraft(commentText)
                  setEditing(true)
                }}
                aria-label="Редагувати відгук"
              >
                <Pencil size={12} />
              </Button>
            )}
            {!confirmingDelete ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Видалити відгук"
                className="hover:text-red-500"
              >
                <Trash2 size={12} />
              </Button>
            ) : (
              <div className="flex items-center gap-1">
                <Button size="xs" variant="destructive" onClick={handleDelete} disabled={busy}>
                  {busy ? '...' : 'Видалити'}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={busy}
                >
                  Ні
                </Button>
              </div>
            )}
          </span>
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="Ваш коментар..."
          />
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSave} disabled={busy}>
              {busy ? 'Збереження...' : 'Зберегти'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(commentText)
                setEditing(false)
                setError('')
              }}
              disabled={busy}
            >
              Скасувати
            </Button>
          </div>
        </div>
      ) : (
        <>
          {commentText && <p className="text-sm text-muted-foreground">{commentText}</p>}
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        </>
      )}
    </div>
  )
}
