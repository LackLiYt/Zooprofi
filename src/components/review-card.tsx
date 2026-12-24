'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BadgeCheck, Pencil, Star, ThumbsUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { formatKyivDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface ReviewCardItem {
  id: number
  rating: number
  comment: string | null
  pros?: string | null
  cons?: string | null
  is_verified_purchase?: boolean
  admin_reply?: string | null
  admin_reply_at?: string | null
  is_edited: boolean
  created_at: string
  author_name: string | null
  user?: { full_name: string | null } | null
  product?: { id: number; name: string; slug: string } | null
}

interface ReviewCardProps {
  review: ReviewCardItem
  isMine?: boolean
  authenticated?: boolean
  voteCount?: number
  votedByMe?: boolean
  onVoteChanged?: (reviewId: number, voted: boolean, count: number) => void
  onUpdated?: (updated: ReviewCardItem) => void
  onDeleted?: (reviewId: number) => void
}

export function ReviewCard({
  review,
  isMine = false,
  authenticated = false,
  voteCount = 0,
  votedByMe = false,
  onVoteChanged,
  onUpdated,
  onDeleted,
}: ReviewCardProps) {
  const router = useRouter()

  const [editing, setEditing] = useState(false)
  const [ratingVal, setRatingVal] = useState(review.rating)
  const [commentText, setCommentText] = useState(review.comment ?? '')
  const [prosText, setProsText] = useState(review.pros ?? '')
  const [consText, setConsText] = useState(review.cons ?? '')
  const [isEdited, setIsEdited] = useState(review.is_edited)

  const [draftRating, setDraftRating] = useState(review.rating)
  const [draft, setDraft] = useState(review.comment ?? '')
  const [draftPros, setDraftPros] = useState(review.pros ?? '')
  const [draftCons, setDraftCons] = useState(review.cons ?? '')

  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [voting, setVoting] = useState(false)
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
        body: JSON.stringify({
          id: review.id,
          rating: draftRating,
          comment: draft,
          pros: draftPros,
          cons: draftCons,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Не вдалося оновити відгук')
        setBusy(false)
        return
      }
      const nextRating = Number(json.review?.rating ?? draftRating)
      const nextComment = json.review?.comment ?? (draft.trim() || null)
      const nextPros = json.review?.pros ?? (draftPros.trim() || null)
      const nextCons = json.review?.cons ?? (draftCons.trim() || null)
      setRatingVal(nextRating)
      setCommentText(nextComment ?? '')
      setProsText(nextPros ?? '')
      setConsText(nextCons ?? '')
      setIsEdited(true)
      setEditing(false)
      onUpdated?.({
        ...review,
        rating: nextRating,
        comment: nextComment,
        pros: nextPros,
        cons: nextCons,
        is_edited: true,
      })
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

  async function handleVote() {
    if (!authenticated) {
      setError('Увійдіть в акаунт, щоб оцінити відгук')
      return
    }
    setVoting(true)
    setError('')
    try {
      const res = await fetch(`/api/reviews/${review.id}/vote`, { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Не вдалося зберегти голос')
        return
      }
      onVoteChanged?.(review.id, Boolean(json.voted), Number(json.count ?? voteCount))
    } catch {
      setError('Помилка з’єднання')
    } finally {
      setVoting(false)
    }
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <span className="font-medium">{displayName}</span>
        <span className="text-sm text-amber-500" aria-label={`Оцінка ${ratingVal} з 5`}>
          {'★'.repeat(ratingVal)}
          {'☆'.repeat(5 - ratingVal)}
        </span>
        {review.is_verified_purchase && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
            <BadgeCheck size={12} />
            Підтверджена покупка
          </span>
        )}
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
                  setDraftRating(ratingVal)
                  setDraft(commentText)
                  setDraftPros(prosText)
                  setDraftCons(consText)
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
        <div className="space-y-2.5">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDraftRating(value)}
                aria-label={`${value} з 5 зірок`}
                className="p-0.5"
              >
                <Star
                  size={18}
                  className={cn(
                    draftRating >= value
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-muted-foreground'
                  )}
                />
              </button>
            ))}
          </div>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Ваш коментар..."
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={draftPros}
              onChange={(e) => setDraftPros(e.target.value)}
              maxLength={500}
              placeholder="Переваги (опційно)"
            />
            <Input
              value={draftCons}
              onChange={(e) => setDraftCons(e.target.value)}
              maxLength={500}
              placeholder="Недоліки (опційно)"
            />
          </div>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSave} disabled={busy}>
              {busy ? 'Збереження...' : 'Зберегти'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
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
        <div className="space-y-2">
          {commentText && <p className="text-sm text-foreground/85">{commentText}</p>}
          {(prosText || consText) && (
            <div className="space-y-1 text-sm">
              {prosText && (
                <p>
                  <span className="font-medium text-emerald-700">Переваги:</span>{' '}
                  <span className="text-muted-foreground">{prosText}</span>
                </p>
              )}
              {consText && (
                <p>
                  <span className="font-medium text-rose-700">Недоліки:</span>{' '}
                  <span className="text-muted-foreground">{consText}</span>
                </p>
              )}
            </div>
          )}

          {review.admin_reply && (
            <div className="mt-2 rounded-lg border-l-2 border-brand bg-brand-light/20 px-3 py-2 text-sm">
              <div className="mb-0.5 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">Відповідь Zooprofi</span>
                {review.admin_reply_at && (
                  <span className="text-xs text-muted-foreground">
                    {formatKyivDate(review.admin_reply_at)}
                  </span>
                )}
              </div>
              <p className="text-foreground/80">{review.admin_reply}</p>
            </div>
          )}

          {onVoteChanged && (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleVote}
                disabled={voting}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  votedByMe
                    ? 'border-brand bg-brand-light/40 text-foreground'
                    : 'border-border text-muted-foreground hover:border-brand/50 hover:text-foreground'
                )}
              >
                <ThumbsUp size={12} />
                Корисно
                {voteCount > 0 && <span className="tabular-nums">({voteCount})</span>}
              </button>
            </div>
          )}

          {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
        </div>
      )}
    </div>
  )
}
