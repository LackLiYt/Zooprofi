'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { HandleSSOCallback } from '@clerk/nextjs'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function SsoCallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')

  return (
    <div className="flex min-h-screen items-center justify-center">
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const url = decorateUrl(redirect)
          if (url.startsWith('http')) {
            window.location.href = url
          } else {
            router.replace(url)
          }
        }}
        navigateToSignIn={() => router.replace('/login')}
        navigateToSignUp={() => router.replace('/signup')}
      />
      <p className="text-sm text-muted-foreground">Завершуємо вхід через Google…</p>
    </div>
  )
}

export default function SsoCallbackPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Завантаження...</div>}>
      <SsoCallbackContent />
    </Suspense>
  )
}
