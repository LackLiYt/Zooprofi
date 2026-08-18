'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

interface ReviewCardProps {
  review: {
    id: number
    rating: number
    comment: string | null
    is_edited: boolean
    created_at: string
    author_name: string | null
    user?: { full_name: string | null } | null
    product?: { id: number; name: string; slug: string } | null
  }
  reviewUserId: string
}

export function ReviewCard({ review, reviewUserId }: ReviewCardProps) {
  const router = useRouter()
  const supabase = createClient()

  const [currentUser, setCurrentUser] = useState<{ id: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(review.comment ?? '')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleted, setDeleted] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setCurrentUser(data.user)
    })
    return () => {
      cancelled = true
    }
  }, [supabase])

  if (deleted) return null

  const isMine = currentUser?.id === reviewUserId

  async function handleSave() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase
      .from('reviews')
      .update({ comment: draft.trim(), is_edited: true })
      .eq('id', review.id)
    if (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    setBusy(false)
    setEditing(false)
    router.refresh()
  }

  async function handleDelete() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase
      .from('reviews')
      .delete()
      .eq('id', review.id)
    if (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    setBusy(false)
    setDeleted(true)
    router.refresh()
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {review.author_name ?? review.user?.full_name ?? 'Анонім'}
        </span>
        <span className="text-sm text-amber-500">
          {'★'.repeat(review.rating)}
          {'☆'.repeat(5 - review.rating)}
        </span>
        {review.is_edited && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            редаговано
          </span>
        )}
        <span className="text-xs text-muted-foreground">
          {new Date(review.created_at).toLocaleDateString('uk-UA')}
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
                onClick={() => setEditing(true)}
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
                setDraft(review.comment ?? '')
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
        review.comment && <p className="text-sm text-muted-foreground">{review.comment}</p>
      )}
    </div>
  )
}