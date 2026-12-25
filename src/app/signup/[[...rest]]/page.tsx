'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { SignUp } from '@clerk/nextjs'
import { Logo } from '@/components/logo'
import { TelegramAuthButton } from '@/components/telegram-auth-button'
import { GoogleAuthButton } from '@/components/google-auth-button'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function SignupContent() {
  const searchParams = useSearchParams()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-light/30 via-background to-brand-light/20 px-4 py-12">
      <Logo className="mb-4 h-12 w-auto" />
      <SignUp
        path="/signup"
        routing="path"
        signInUrl="/login"
        fallbackRedirectUrl={redirect}
        forceRedirectUrl={redirect !== '/' ? redirect : undefined}
      />
      <div className="mt-4 w-full max-w-sm space-y-2">
        <GoogleAuthButton redirectTo={redirect} />
        <TelegramAuthButton purpose="signup" redirectTo={redirect} />
      </div>
    </div>
  )
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Завантаження...</div>}>
      <SignupContent />
    </Suspense>
  )
}
