'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, Loader2, Smartphone } from 'lucide-react'
import { useSignIn } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export function TelegramPhoneOtp({ redirectTo = '/' }: { redirectTo?: string }) {
  const { signIn } = useSignIn()
  const safeRedirect = sanitizeRedirectPath(redirectTo, '/')
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((p) => (p <= 1 ? 0 : p - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  async function sendCode(target: string) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/telegram-otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: target }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        phone?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Не вдалося надіслати код у Telegram.')
        return
      }
      setNormalizedPhone(json.phone ?? target)
      setCode('')
      setCooldown(60)
      setStep('code')
    } catch {
      setError('Помилка мережі. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/telegram-otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizedPhone,
          code,
          redirectTo: safeRedirect,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        ticket?: string
        redirectTo?: string
        error?: string
      }
      if (!res.ok || !json.ok || !json.ticket) {
        setError(json.error ?? 'Не вдалося перевірити код.')
        return
      }

      const { error: ticketError } = await signIn.ticket({ ticket: json.ticket })
      if (ticketError) {
        setError('Не вдалося завершити вхід.')
        return
      }
      const target = sanitizeRedirectPath(json.redirectTo, safeRedirect)
      let navigated = false
      const { error: finalizeError } = await signIn.finalize({
        navigate: async ({ decorateUrl }) => {
          navigated = true
          window.location.href = decorateUrl(target)
        },
      })
      if (finalizeError) {
        setError('Не вдалося активувати сесію.')
        return
      }
      if (!navigated) {
        window.location.href = target
      }
    } catch {
      setError('Помилка мережі. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="w-full gap-2"
        onClick={() => setOpen(true)}
      >
        <Smartphone size={15} className="text-muted-foreground" />
        Код входу за номером (у Telegram)
      </Button>
    )
  }

  return (
    <div className="rounded-lg border bg-card p-3.5 shadow-[0_1px_2px_0_rgb(15_23_42/0.04)]">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <Smartphone size={14} className="text-brand" />
          Вхід за номером (код у Telegram)
        </span>
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            setStep('phone')
            setCode('')
            setError('')
          }}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Закрити
        </button>
      </div>

      {step === 'phone' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendCode(phone)
          }}
          className="space-y-2.5"
        >
          <div className="space-y-1">
            <Label htmlFor="tg-otp-phone" className="text-xs">
              Номер телефону
            </Label>
            <Input
              id="tg-otp-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+380501234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              autoFocus
            />
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <Button type="submit" className="w-full gap-2" disabled={busy}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {busy ? 'Надсилання…' : 'Отримати код у Telegram'}
          </Button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-2.5">
          <p className="text-xs text-muted-foreground">
            Надіслали 6-значний код у Telegram для номера{' '}
            <span className="font-medium text-foreground">{normalizedPhone}</span>.
          </p>
          <div className="space-y-1">
            <Label htmlFor="tg-otp-code" className="text-xs">
              Код із Telegram
            </Label>
            <Input
              id="tg-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center font-mono text-base tracking-[0.3em]"
              required
              autoFocus
            />
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <Button type="submit" className="w-full gap-2" disabled={busy || code.length !== 6}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {busy ? 'Перевірка…' : 'Увійти'}
          </Button>
          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setStep('phone')
                setCode('')
                setError('')
              }}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={12} />
              Змінити номер
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => void sendCode(normalizedPhone)}
              className="text-brand-dark hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              {cooldown > 0 ? `Повторити (${cooldown} с)` : 'Надіслати ще раз'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
