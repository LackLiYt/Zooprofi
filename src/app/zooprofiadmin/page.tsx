'use client'

import { Suspense, useState } from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { sanitizeRedirectPath } from '@/lib/security/redirect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function AdminLoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const searchParams = useSearchParams()
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/admin')
  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { data, error: signErr } = await supabase.auth.signInWithPassword({ email, password })

    if (signErr || !data.user) {
      setError(
        signErr?.message === 'Invalid login credentials'
          ? 'Невірний email або пароль'
          : (signErr?.message ?? 'Помилка входу')
      )
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle()

    if (!profile || !['admin', 'manager'].includes(profile.role)) {
      await supabase.auth.signOut()
      setError('Доступ дозволено лише адміністраторам та менеджерам.')
      setLoading(false)
      return
    }

    // Full reload guarantees fresh SSR auth cookies reach src/proxy.ts without cookie race
    window.location.href = redirect
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <Card size="sm" className="w-full max-w-sm">
        <CardHeader className="text-center">
          <Image
            src="/zooprofi-blue.svg"
            alt="Zooprofi"
            width={1623}
            height={452}
            className="mx-auto mb-2 h-12 w-auto"
          />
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

            {error && <p className="text-sm text-red-500">{error}</p>}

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
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">Завантаження...</div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  )
}
