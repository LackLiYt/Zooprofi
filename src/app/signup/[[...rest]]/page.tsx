'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { SignUp } from '@clerk/nextjs'
import { Logo } from '@/components/logo'
import { TelegramAuthButton } from '@/components/telegram-auth-button'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function SignupContent() {
  const searchParams = useSearchParams()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-light/30 via-background to-brand-light/20 px-4 py-12">
      <Logo className="mb-6 h-12 w-auto" preload />
      <div className="min-h-[500px]">
        <SignUp
          path="/signup"
          routing="path"
          signInUrl="/login"
          fallbackRedirectUrl={redirect}
          forceRedirectUrl={redirect !== '/' ? redirect : undefined}
        />
      </div>
      <div className="mt-6 w-full max-w-[400px]">
        <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span>або</span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <TelegramAuthButton purpose="signup" redirectTo={redirect} />
      </div>
    </div>
  )
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[720px] items-center justify-center">Завантаження...</div>}>
      <SignupContent />
    </Suspense>
  )
}
