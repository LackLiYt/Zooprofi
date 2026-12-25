'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { SignIn } from '@clerk/nextjs'
import { Logo } from '@/components/logo'
import { TelegramAuthButton } from '@/components/telegram-auth-button'
import { GoogleAuthButton } from '@/components/google-auth-button'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function LoginContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')
  const tab = searchParams.get('tab')

  useEffect(() => {
    if (tab === 'signup') {
      const qs = redirect !== '/' ? `?redirect=${encodeURIComponent(redirect)}` : ''
      router.replace(`/signup${qs}`)
    }
  }, [tab, redirect, router])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-light/30 via-background to-brand-light/20 px-4 py-12">
      <Logo className="mb-4 h-12 w-auto" />
      <SignIn
        path="/login"
        routing="path"
        signUpUrl="/signup"
        fallbackRedirectUrl={redirect}
        forceRedirectUrl={redirect !== '/' ? redirect : undefined}
      />
      <div className="mt-4 w-full max-w-sm space-y-2">
        <GoogleAuthButton redirectTo={redirect} />
        <TelegramAuthButton purpose="login" redirectTo={redirect} />
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Завантаження...</div>}>
      <LoginContent />
    </Suspense>
  )
}
