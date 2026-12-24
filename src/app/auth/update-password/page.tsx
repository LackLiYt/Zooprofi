'use client'

import { Suspense, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useClerk, useUser } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function UpdatePasswordForm() {
  const { isLoaded, isSignedIn } = useUser()
  const { openUserProfile } = useClerk()
  const router = useRouter()

  useEffect(() => {
    if (isLoaded && !isSignedIn) router.replace('/login?redirect=/account')
  }, [isLoaded, isSignedIn, router])

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Перевірка сесії...
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-light/30 via-background to-brand-light/20 px-4 py-12">
      <Card size="sm" className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Новий пароль</CardTitle>
          <p className="text-sm text-muted-foreground">Пароль керується у профілі Clerk</p>
        </CardHeader>
        <CardContent>
          <Button type="button" className="w-full" onClick={() => void openUserProfile()}>
            Відкрити профіль і змінити пароль
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export default function UpdatePasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">Завантаження...</div>
      }
    >
      <UpdatePasswordForm />
    </Suspense>
  )
}
