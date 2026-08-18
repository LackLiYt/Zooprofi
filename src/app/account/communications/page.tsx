import { getMyReviews } from '@/lib/queries/reviews'
import { createClient } from '@/lib/supabase/server'
import { ReviewCard } from '@/components/review-card'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AccountCommunicationsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const reviews = await getMyReviews()

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Історія комунікацій</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Мої відгуки</CardTitle>
        </CardHeader>
        <CardContent>
          {reviews.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              Ви ще не залишали відгуків
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  reviewUserId={user?.id ?? ''}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}