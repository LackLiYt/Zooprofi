import { getAdminReviews } from '@/lib/admin/actions'
import { ReviewsModerator } from '@/components/admin/reviews-moderator'

export default async function AdminReviewsPage() {
  const reviews = await getAdminReviews()

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Відгуки та модерація</h1>
      <ReviewsModerator reviews={reviews} />
    </div>
  )
}
