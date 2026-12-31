'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { useClerk } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { useCart } from '@/context/cart'
import { useWishlist } from '@/context/wishlist'
import { cn } from '@/lib/utils'

export function LogoutButton({
  className,
  variant = 'outline',
}: {
  className?: string
  variant?: 'outline' | 'nav'
}) {
  const router = useRouter()
  const { signOut } = useClerk()
  const { resetLocalCart } = useCart()
  const { clearLocal: clearLocalWishlist } = useWishlist()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleLogout() {
    setBusy(true)
    resetLocalCart()
    clearLocalWishlist()
    await signOut({ redirectUrl: '/login' })
    setBusy(false)
    setOpen(false)
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      {variant === 'nav' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-destructive',
            className
          )}
        >
          <LogOut size={17} className="shrink-0" />
          Вийти
        </button>
      ) : (
        <Button
          variant="outline"
          className={cn('w-full', className)}
          onClick={() => setOpen(true)}
        >
          Вийти
        </Button>
      )}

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
