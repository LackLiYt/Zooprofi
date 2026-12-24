import { getAdminBrands } from '@/lib/admin/brand-actions'
import { BrandsManager } from '@/components/admin/brands-manager'

export const dynamic = 'force-dynamic'

export default async function AdminBrandsPage() {
  const brands = await getAdminBrands()
  return <BrandsManager brands={brands} />
}
