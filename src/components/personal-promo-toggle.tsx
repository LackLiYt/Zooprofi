'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sparkles } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function PersonalPromoToggle({
  userId,
  initialEnabled,
}: {
  userId: string
  initialEnabled: boolean
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [enabled, setEnabled] = useState(initialEnabled)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleToggle(next: boolean) {
    setSaving(true)
    setError('')
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ personal_promo_enabled: next })
      .eq('id', userId)

    setSaving(false)
    if (updErr) {
      setError(updErr.message)
      return
    }
    setEnabled(next)
    router.refresh()
  }

  return (
    <div className="space-y-1.5">
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border bg-muted/20 p-3.5">
        <div className="flex items-start gap-2.5">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-brand-dark" />
          <div>
            <p className="text-sm font-medium text-foreground">
              Персоналізовані акції та знижки
            </p>
            <p className="text-xs text-muted-foreground">
              Персональні промокоди та підібрані знижки на основі ваших улюбленців і замовлень.
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0 accent-[#F7A823]"
          checked={enabled}
          disabled={saving}
          onChange={(e) => void handleToggle(e.target.checked)}
        />
      </label>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
