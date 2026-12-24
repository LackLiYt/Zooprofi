'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/password-input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function translateAuthError(message: string): string {
  const map: Record<string, string> = {
    'New password should be different from the old password':
      'Новий пароль не повинен збігатися зі старим',
    'Password should be at least 6 characters':
      'Пароль має містити щонайменше 6 символів',
    'A user with this email address has already been registered':
      'Користувач із таким email уже зареєстрований',
  }
  return map[message] ?? message
}

function UpdatePasswordForm() {
  const [checked, setChecked] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return
      if (!data.user) {
        router.replace('/login')
        return
      }
      setChecked(true)
    })
    return () => {
      cancelled = true
    }
  }, [router, supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccess('')

    if (password.length < 6) {
      setError('Пароль має містити щонайменше 6 символів')
      setLoading(false)
      return
    }

    if (password !== confirmPassword) {
      setError('Паролі не співпадають')
      setLoading(false)
      return
    }

    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      setError(translateAuthError(error.message))
      setLoading(false)
      return
    }

    setSuccess('Пароль змінено!')
    setLoading(false)
    router.push('/account')
    router.refresh()
  }

  if (!checked) {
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
          <p className="text-sm text-muted-foreground">
            Встановіть новий пароль для вашого акаунта
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">Новий пароль</Label>
              <PasswordInput
                id="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
              <p className="text-xs text-muted-foreground">Мінімум 6 символів</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-new-password">Підтвердіть пароль</Label>
              <PasswordInput
                id="confirm-new-password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            {error && <p className="text-sm text-red-500">{error}</p>}
            {success && <p className="text-sm text-green-600">{success}</p>}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Збереження...' : 'Змінити пароль'}
            </Button>
          </form>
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
