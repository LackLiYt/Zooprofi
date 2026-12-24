'use client'

import { useEffect, useMemo, useState } from 'react'
import { Star } from 'lucide-react'
import { ReviewCard, type ReviewCardItem } from '@/components/review-card'
import { ReviewForm } from '@/components/review-form'
import { ukPlural } from '@/lib/format'
import { cn } from '@/lib/utils'

interface ProductReviewsProps {
  productId: number
  initialReviews: ReviewCardItem[]
}

type SortKey = 'newest' | 'helpful' | 'highest' | 'lowest'

export function ProductReviews({ productId, initialReviews }: ProductReviewsProps) {
  const [reviews, setReviews] = useState<ReviewCardItem[]>(initialReviews)
  const [checked, setChecked] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [myReviewId, setMyReviewId] = useState<number | null>(null)
  const [voteCounts, setVoteCounts] = useState<Record<number, number>>({})
  const [myVotes, setMyVotes] = useState<Set<number>>(new Set())
  const [sortBy, setSortBy] = useState<SortKey>('newest')
  const [verifiedOnly, setVerifiedOnly] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/reviews?productId=${productId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setAuthenticated(Boolean(data.authenticated))
        setMyReviewId(typeof data.myReviewId === 'number' ? data.myReviewId : null)
        if (data.voteCounts && typeof data.voteCounts === 'object') {
          setVoteCounts(data.voteCounts as Record<number, number>)
        }
        if (Array.isArray(data.myVotes)) {
          setMyVotes(new Set(data.myVotes.map(Number)))
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  const stats = useMemo(() => {
    const total = reviews.length
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    let sum = 0
    for (const r of reviews) {
      sum += r.rating
      const star = Math.max(1, Math.min(5, Math.round(r.rating)))
      counts[star] += 1
    }
    const avg = total > 0 ? sum / total : 0
    return { total, avg, counts }
  }, [reviews])

  const visibleReviews = useMemo(() => {
    const filtered = verifiedOnly
      ? reviews.filter((r) => Boolean(r.is_verified_purchase))
      : reviews
    const sorted = [...filtered]
    sorted.sort((a, b) => {
      if (sortBy === 'helpful') {
        const diff = (voteCounts[b.id] ?? 0) - (voteCounts[a.id] ?? 0)
        if (diff !== 0) return diff
      } else if (sortBy === 'highest') {
        if (b.rating !== a.rating) return b.rating - a.rating
      } else if (sortBy === 'lowest') {
        if (a.rating !== b.rating) return a.rating - b.rating
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
    return sorted
  }, [reviews, verifiedOnly, sortBy, voteCounts])

  return (
    <>
      {reviews.length > 0 && (
        <section className="mt-12 space-y-6">
          <h2 className="text-2xl font-semibold">Відгуки ({stats.total})</h2>

          <div className="grid gap-6 rounded-xl border bg-muted/20 p-5 sm:grid-cols-[200px_1fr]">
            <div className="flex flex-col items-center justify-center text-center sm:border-r sm:pr-6">
              <span className="text-4xl font-bold tabular-nums">{stats.avg.toFixed(1)}</span>
              <div className="mt-1 flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    size={16}
                    className={cn(
                      s <= Math.round(stats.avg)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-gray-300'
                    )}
                  />
                ))}
              </div>
              <span className="mt-1 text-xs text-muted-foreground">
                {stats.total} {ukPlural(stats.total, ['відгук', 'відгуки', 'відгуків'])}
              </span>
            </div>

            <div className="space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = stats.counts[star] ?? 0
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-8 shrink-0 font-medium tabular-nums">{star} ★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['newest', 'Найновіші'],
                  ['helpful', 'Корисні'],
                  ['highest', 'Висока оцінка'],
                  ['lowest', 'Низька оцінка'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    sortBy === key
                      ? 'border-brand bg-brand-light/40 text-foreground'
                      : 'border-border text-muted-foreground hover:border-brand/50'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-brand"
              />
              Тільки підтверджені покупки
            </label>
          </div>

          <div className="space-y-4">
            {visibleReviews.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Немає відгуків за обраним фільтром.
              </p>
            ) : (
              visibleReviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  isMine={myReviewId !== null && review.id === myReviewId}
                  authenticated={authenticated}
                  voteCount={voteCounts[review.id] ?? 0}
                  votedByMe={myVotes.has(review.id)}
                  onVoteChanged={(reviewId, voted, count) => {
                    setVoteCounts((prev) => ({ ...prev, [reviewId]: count }))
                    setMyVotes((prev) => {
                      const next = new Set(prev)
                      if (voted) next.add(reviewId)
                      else next.delete(reviewId)
                      return next
                    })
                  }}
                  onUpdated={(updated) => {
                    setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                  }}
                  onDeleted={(deletedId) => {
                    setReviews((prev) => prev.filter((r) => r.id !== deletedId))
                    if (myReviewId === deletedId) setMyReviewId(null)
                  }}
                />
              ))
            )}
          </div>
        </section>
      )}

      {checked && (
        <section className="mt-8">
          <h2 className="mb-4 text-2xl font-semibold">Залишити відгук</h2>
          <ReviewForm
            productId={productId}
            authenticated={authenticated}
            hasExistingReview={myReviewId !== null}
            onCreated={(created) => {
              setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
              setMyReviewId(created.id)
            }}
          />
        </section>
      )}
    </>
  )
}
