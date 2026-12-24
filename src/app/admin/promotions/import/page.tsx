import { Suspense } from 'react'
import { ImportWorkbench } from '@/components/admin/import-workbench'

export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ batch?: string; mode?: string; from?: string }>
}

export default async function AdminPromotionsImportPage({ searchParams }: Props) {
  const sp = await searchParams
  const key = `${sp.batch ?? 'new'}:${sp.mode ?? 'auto'}:${sp.from ?? ''}`

  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Завантаження…</p>}>
      <ImportWorkbench key={key} />
    </Suspense>
  )
}
