'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleLogout() {
    setBusy(true)
    const supabase = createClient()
    await supabase.auth.signOut()
    setBusy(false)
    setOpen(false)
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      <Button
        variant="outline"
        className={cn('w-full', className)}
        onClick={() => setOpen(true)}
      >
        Вийти
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-card p-5 shadow-lg ring-1 ring-foreground/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">Вийти з акаунта?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ви впевнені, що хочете вийти?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Скасувати
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleLogout}
                disabled={busy}
                className="gap-1.5"
              >
                <LogOut size={14} />
                {busy ? 'Вихід...' : 'Так, вийти'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}