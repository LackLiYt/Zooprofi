'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import Link from 'next/link'
import { MessageSquare } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { TelegramAuthButton } from '@/components/telegram-auth-button'
import { SmsAuthForm } from '@/components/sms-auth-form'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

function AuthForm({ initialTab }: { initialTab: string }) {
  const searchParams = useSearchParams()
  const [tab, setTab] = useState(initialTab)
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState(searchParams.get('error')
    ? 'Не вдалося завершити дію. Спробуйте ще раз.'
    : '')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [showSms, setShowSms] = useState(false)
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), '/')
  const supabase = createClient()

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccess('')

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/update-password`,
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    setSuccess('Інструкції для скидання пароля надіслано на вашу пошту.')
    setLoading(false)
  }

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

    // ponytail: full reload, not router.push — guarantees the fresh session cookies reach the server; client-nav + refresh races the cookie write and loops back to /login
    window.location.href = redirect
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccess('')

    if (password !== confirmPassword) {
      setError('Паролі не співпадають')
      setLoading(false)
      return
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirect)}`,
      },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    if (data.session) {
      setSuccess('Реєстрація успішна! Вхід виконано.')
      setNeedsConfirmation(false)
      // ponytail: full reload — same reason as login above, fresh cookies must reach the server
      window.location.href = redirect
      return
    }

    setNeedsConfirmation(true)
    setSuccess('Реєстрація успішна! Надіслали лист для підтвердження на вашу пошту.')
    setLoading(false)
  }

  async function handleResendConfirmation() {
    setLoading(true)
    setError('')
    setSuccess('')

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirect)}`,
      },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    setSuccess('Лист для підтвердження надіслано повторно.')
    setLoading(false)
  }

  async function handleGoogleLogin() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirect)}` },
    })

    if (error) {
      setError(error.message)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-light/30 via-white to-brand-light/20 px-4 py-12">
      <Card size="sm" className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href="/" className="mx-auto mb-2">
            <svg width="48" height="48" viewBox="0 0 320 100" className="h-12 w-auto">
              <rect width="320" height="100" fill="#F7A823" rx="12"/>
              <path fill="#fff" d="M49.88 16.153c2.26-1.308 5.98-1.308 8.24 0l16.53 9.544c2.26 1.305 4.12 4.504 4.12 7.118v19.088c0 2.613-1.86 5.813-4.12 7.118l-16.53 9.544c-2.26 1.305-5.98 1.305-8.24 0l-16.53-9.544c-2.26-1.305-4.12-4.505-4.12-7.118V32.815c0-2.614 1.86-5.813 4.12-7.118l16.53-9.544z"/>
            </svg>
          </Link>
          <CardTitle className="text-2xl">Ласкаво просимо!</CardTitle>
          <p className="text-sm text-muted-foreground">Увійдіть або створіть акаунт</p>
        </CardHeader>

        <CardContent>
          {forgot ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Вкажіть ваш email — надішлемо посилання для скидання пароля.
              </p>

              <div className="space-y-2">
                <Label htmlFor="forgot-email">Email</Label>
                <Input
                  id="forgot-email"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {error && (
                <p className="text-sm text-red-500">{error}</p>
              )}

              {success && (
                <p className="text-sm text-green-600">{success}</p>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Надсилання...' : 'Надіслати'}
              </Button>

              <button
                type="button"
                onClick={() => { setForgot(false); setError(''); setSuccess('') }}
                className="w-full text-center text-sm text-muted-foreground hover:text-brand transition-colors"
              >
                Повернутися до входу
              </button>
            </form>
          ) : (
          <>
          <Tabs value={tab} onValueChange={(v) => { setTab(v); setError(''); setSuccess(''); setNeedsConfirmation(false) }}>
            <TabsList className="w-full mb-6">
              <TabsTrigger value="login" className="flex-1">Вхід</TabsTrigger>
              <TabsTrigger value="signup" className="flex-1">Реєстрація</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="your@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">Пароль</Label>
                    <button
                      type="button"
                      onClick={() => { setForgot(true); setError(''); setSuccess(''); setNeedsConfirmation(false) }}
                      className="text-xs text-brand hover:text-brand-dark transition-colors"
                    >
                      Забули пароль?
                    </button>
                  </div>
                  <PasswordInput
                    id="login-password"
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
                  {loading ? 'Вхід...' : 'Увійти'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Ім&apos;я</Label>
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="Іван Петренко"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="your@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-password">Пароль</Label>
                  <PasswordInput
                    id="signup-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                  <p className="text-xs text-muted-foreground">
                    Мінімум 6 символів
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-confirm">Підтвердіть пароль</Label>
                  <PasswordInput
                    id="signup-confirm"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>

                {error && (
                  <p className="text-sm text-red-500">{error}</p>
                )}

                {success && !needsConfirmation && (
                  <p className="text-sm text-green-600">{success}</p>
                )}

                {needsConfirmation && (
                  <div className="space-y-1">
                    <p className="text-sm text-green-600">{success}</p>
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      disabled={loading}
                      className="w-full text-center text-sm text-brand hover:text-brand-dark transition-colors disabled:opacity-50"
                    >
                      {loading ? 'Надсилання...' : 'Надіслати лист ще раз'}
                    </button>
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Реєстрація...' : 'Зареєструватися'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <div className="relative my-6">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
              або
            </span>
          </div>

          <Button
            variant="outline"
            className="w-full gap-2"
            onClick={handleGoogleLogin}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Продовжити з Google
          </Button>

          <div className="mt-2.5">
            <TelegramAuthButton
              purpose={tab === 'signup' ? 'signup' : 'login'}
              redirectTo={redirect}
            />
          </div>

          <div className="mt-2.5">
            {showSms ? (
              <SmsAuthForm
                purpose={tab === 'signup' ? 'signup' : 'login'}
                redirectTo={redirect}
                onCancel={() => setShowSms(false)}
                compact
              />
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2"
                onClick={() => setShowSms(true)}
              >
                <MessageSquare size={16} />
                {tab === 'signup' ? 'Реєстрація за SMS' : 'Увійти за SMS'}
              </Button>
            )}
          </div>
          </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function AuthContent() {
  const searchParams = useSearchParams()
  const tab = searchParams.get('tab') === 'signup' ? 'signup' : 'login'
  return <AuthForm initialTab={tab} />
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Завантаження...</div>}>
      <AuthContent />
    </Suspense>
  )
}
