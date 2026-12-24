import { getPromotionsOverview } from '@/lib/admin/promotion-actions'
import { PromotionsDashboard } from '@/components/admin/promotions-dashboard'

export const dynamic = 'force-dynamic'

export default async function AdminPromotionsPage() {
  const overview = await getPromotionsOverview()

  return (
    <PromotionsDashboard
      migrationPending={overview.migrationPending}
      campaigns={overview.campaigns}
      products={overview.products}
      brands={overview.brands}
      categories={overview.categories}
      batches={overview.batches}
    />
  )
}
