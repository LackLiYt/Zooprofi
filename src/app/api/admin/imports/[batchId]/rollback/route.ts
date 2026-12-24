import { NextResponse } from 'next/server'
import { AuthError, requireStaff } from '@/lib/auth/require-staff'
import { revalidateCatalogPaths } from '@/lib/imports/catalog'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(
  _req: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { supabase, user } = await requireStaff()
    const { batchId } = await context.params
    if (!UUID_RE.test(batchId)) {
      return NextResponse.json({ error: 'Некоректний ID батча' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('rollback_import_batch', {
      p_batch_id: batchId,
      p_actor_id: user.id,
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    revalidateCatalogPaths()
    return NextResponse.json({ rolledBack: true, result: data })
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Помилка відкату імпорту' },
      { status: 500 }
    )
  }
}
