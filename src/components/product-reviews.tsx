'use client'

import { useEffect, useState } from 'react'
import { ReviewCard, type ReviewCardItem } from '@/components/review-card'
import { ReviewForm } from '@/components/review-form'

interface ProductReviewsProps {
  productId: number
  initialReviews: ReviewCardItem[]
}

export function ProductReviews({ productId, initialReviews }: ProductReviewsProps) {
  const [reviews, setReviews] = useState<ReviewCardItem[]>(initialReviews)
  const [checked, setChecked] = useState(false)
  const [authenticated, setAuthenticated] = useState(false)
  const [myReviewId, setMyReviewId] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/reviews?productId=${productId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setAuthenticated(Boolean(data.authenticated))
        setMyReviewId(typeof data.myReviewId === 'number' ? data.myReviewId : null)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  return (
    <>
      {reviews.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-2xl font-semibold">Відгуки</h2>
          <div className="space-y-4">
            {reviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                isMine={myReviewId !== null && review.id === myReviewId}
                onUpdated={(updated) => {
                  setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
                }}
                onDeleted={(deletedId) => {
                  setReviews((prev) => prev.filter((r) => r.id !== deletedId))
                  if (myReviewId === deletedId) setMyReviewId(null)
                }}
              />
            ))}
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
