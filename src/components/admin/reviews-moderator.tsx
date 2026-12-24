'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BadgeCheck, Eye, EyeOff, Home, MessageSquareReply, Trash2 } from 'lucide-react'
import {
  deleteReviewAdmin,
  moderateReview,
  replyToReview,
  toggleReviewOnHome,
  type AdminReviewRow,
} from '@/lib/admin/actions'
import { formatKyivDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type FilterKey = 'all' | 'approved' | 'hidden' | 'unanswered'

export function ReviewsModerator({ reviews }: { reviews: AdminReviewRow[] }) {
  const router = useRouter()
  const [filter, setFilter] = useState<FilterKey>('all')
  const [replyingId, setReplyingId] = useState<number | null>(null)
  const [replyDraft, setReplyDraft] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const filtered = reviews.filter((r) => {
    if (filter === 'approved') return r.is_approved
    if (filter === 'hidden') return !r.is_approved
    if (filter === 'unanswered') return !r.admin_reply
    return true
  })

  function runAction(id: number, fn: () => Promise<void>) {
    setBusyId(id)
    setError(null)
    startTransition(async () => {
      try {
        await fn()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Помилка виконання дії')
      } finally {
        setBusyId(null)
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', `Усі (${reviews.length})`],
            ['approved', `Опубліковані (${reviews.filter((r) => r.is_approved).length})`],
            ['hidden', `Приховані (${reviews.filter((r) => !r.is_approved).length})`],
            ['unanswered', `Без відповіді (${reviews.filter((r) => !r.admin_reply).length})`],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? 'default' : 'outline'}
            onClick={() => setFilter(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Відгуків за цим фільтром немає.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const isBusy = busyId === r.id
            const isReplying = replyingId === r.id
            return (
              <div key={r.id} className="rounded-lg border bg-card p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{r.author_name || 'Покупець'}</span>
                    <span className="text-amber-500">
                      {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}
                    </span>
                    <Badge variant={r.is_approved ? 'default' : 'secondary'}>
                      {r.is_approved ? 'Опубліковано' : 'Приховано'}
                    </Badge>
                    {r.is_verified_purchase && (
                      <Badge variant="outline" className="gap-1 border-emerald-300 text-emerald-700">
                        <BadgeCheck size={12} /> Підтверджена покупка
                      </Badge>
                    )}
                    {r.show_on_home && (
                      <Badge variant="outline" className="gap-1 border-brand/60 bg-brand-light/30 text-foreground">
                        <Home size={12} /> На головній
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {formatKyivDateTime(r.created_at)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => runAction(r.id, () => toggleReviewOnHome(r.id, !r.show_on_home))}
                    >
                      <Home size={12} className="mr-1" />
                      {r.show_on_home ? 'З головної' : 'На головну'}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => runAction(r.id, () => moderateReview(r.id, !r.is_approved))}
                    >
                      {r.is_approved ? <EyeOff size={12} className="mr-1" /> : <Eye size={12} className="mr-1" />}
                      {r.is_approved ? 'Приховати' : 'Схвалити'}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => {
                        setReplyingId(isReplying ? null : r.id)
                        setReplyDraft(r.admin_reply ?? '')
                      }}
                    >
                      <MessageSquareReply size={12} className="mr-1" />
                      {r.admin_reply ? 'Змінити відповідь' : 'Відповісти'}
                    </Button>
                    <Button
                      size="xs"
                      variant="destructive"
                      disabled={isBusy}
                      onClick={() => {
                        if (!window.confirm('Видалити цей відгук назавжди?')) return
                        runAction(r.id, () => deleteReviewAdmin(r.id))
                      }}
                    >
                      <Trash2 size={12} />
                    </Button>
                  </div>
                </div>

                {r.product && (
                  <p className="text-xs text-muted-foreground">
                    Товар:{' '}
                    <Link href={`/products/${r.product.slug}`} className="text-primary hover:underline">
                      {r.product.name}
                    </Link>
                  </p>
                )}

                {r.comment && <p className="text-sm">{r.comment}</p>}
                {r.pros && (
                  <p className="text-sm">
                    <span className="font-medium text-emerald-700">Переваги:</span> {r.pros}
                  </p>
                )}
                {r.cons && (
                  <p className="text-sm">
                    <span className="font-medium text-rose-700">Недоліки:</span> {r.cons}
                  </p>
                )}

                {r.admin_reply && !isReplying && (
                  <div className="rounded-md border-l-2 border-brand bg-brand-light/20 px-3 py-2 text-sm">
                    <p className="text-xs font-semibold">Відповідь Zooprofi</p>
                    <p>{r.admin_reply}</p>
                  </div>
                )}

                {isReplying && (
                  <div className="space-y-2 border-t pt-3">
                    <Textarea
                      rows={2}
                      maxLength={1500}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Офіційна відповідь від команди Zooprofi..."
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(r.id, async () => {
                            await replyToReview(r.id, replyDraft)
                            setReplyingId(null)
                          })
                        }
                      >
                        Зберегти відповідь
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={() => setReplyingId(null)}
                      >
                        Скасувати
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
