'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function AdminLoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') || '/admin'
  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message === 'Invalid login credentials'
        ? 'Невірний email або пароль'
        : error.message)
      setLoading(false)
      return
    }

    router.push(redirect)
    router.refresh()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <Card size="sm" className="w-full max-w-sm">
        <CardHeader className="text-center">
          <svg width="40" height="40" viewBox="0 0 320 100" className="mx-auto mb-2 h-10 w-auto">
            <rect width="320" height="100" fill="#F7A823" rx="12"/>
            <path fill="#fff" d="M49.88 16.153c2.26-1.308 5.98-1.308 8.24 0l16.53 9.544c2.26 1.305 4.12 4.504 4.12 7.118v19.088c0 2.613-1.86 5.813-4.12 7.118l-16.53 9.544c-2.26 1.305-5.98 1.305-8.24 0l-16.53-9.544c-2.26-1.305-4.12-4.505-4.12-7.118V32.815c0-2.614 1.86-5.813 4.12-7.118l16.53-9.544z"/>
          </svg>
          <CardTitle className="text-xl">Панель адміністратора</CardTitle>
          <p className="text-sm text-muted-foreground">Доступ лише для персоналу</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                placeholder="admin@zooprofi.ua"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="admin-password">Пароль</Label>
              <Input
                id="admin-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <p className="text-sm text-red-500">{error}</p>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Вхід...' : 'Увійти в панель'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Завантаження...</div>}>
      <AdminLoginForm />
    </Suspense>
  )
}
