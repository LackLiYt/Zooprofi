'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { SignIn } from '@clerk/nextjs'
import { Logo } from '@/components/logo'
import { TelegramAuthButton } from '@/components/telegram-auth-button'
import { TelegramPhoneOtp } from '@/components/telegram-phone-otp'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function LoginContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')
  const tab = searchParams.get('tab')
  const email = searchParams.get('email')?.trim()

  useEffect(() => {
    if (tab === 'signup') {
      const qs = new URLSearchParams()
      if (redirect !== '/') qs.set('redirect', redirect)
      if (email) qs.set('email', email)
      const q = qs.toString()
      router.replace(`/signup${q ? `?${q}` : ''}`)
    }
  }, [tab, redirect, email, router])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-light/30 via-background to-brand-light/20 px-4 py-12">
      <Logo className="mb-6 h-12 w-auto" preload />
      <div className="min-h-[500px]">
        <SignIn
          path="/login"
          routing="path"
          signUpUrl="/signup"
          fallbackRedirectUrl={redirect}
          forceRedirectUrl={redirect !== '/' ? redirect : undefined}
        />
      </div>
      <div className="mt-6 w-full max-w-[400px] space-y-2.5">
        <div className="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          <span>або</span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <TelegramAuthButton purpose="login" redirectTo={redirect} />
        <TelegramPhoneOtp redirectTo={redirect} />
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[720px] items-center justify-center">Завантаження...</div>}>
      <LoginContent />
    </Suspense>
  )
}
