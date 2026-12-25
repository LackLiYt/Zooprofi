'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useSignIn } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { IconGoogle } from '@/components/icons'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export function GoogleAuthButton({ redirectTo = '/' }: { redirectTo?: string }) {
  const { signIn } = useSignIn()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const safeRedirect = sanitizeRedirectPath(redirectTo, '/')

  async function start() {
    setLoading(true)
    setError(null)
    try {
      const { error } = await signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: safeRedirect,
        redirectCallbackUrl: `/sso-callback?redirect=${encodeURIComponent(safeRedirect)}`,
      })
      if (error) {
        setError(error.longMessage ?? error.message ?? 'Не вдалося увійти через Google')
        setLoading(false)
      }
      // No error: browser is redirecting to Google, keep the spinner.
    } catch {
      setError('Не вдалося увійти через Google')
      setLoading(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={loading}
        onClick={start}
        className="w-full gap-2 bg-white"
      >
        {loading ? <Loader2 size={16} className="animate-spin" /> : <IconGoogle size={18} />}
        Продовжити через Google
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
