'use client'

import { useEffect, useState } from 'react'
import { MessageSquare, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export interface SmsCompletePayload {
  phone: string
  phoneVerifiedAt?: string
  phoneVerifiedVia?: 'sms'
  redirectTo?: string
  created?: boolean
}

interface SmsAuthFormProps {
  purpose: 'login' | 'signup' | 'verify_phone'
  initialPhone?: string
  redirectTo?: string
  onCompleted?: (payload: SmsCompletePayload) => void
  onCancel?: () => void
  compact?: boolean
}

export function SmsAuthForm({
  purpose,
  initialPhone = '',
  redirectTo = '/',
  onCompleted,
  onCancel,
  compact = false,
}: SmsAuthFormProps) {
  const safeRedirect = sanitizeRedirectPath(redirectTo, '/')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [sentPurpose, setSentPurpose] = useState(purpose)
  const [phone, setPhone] = useState(initialPhone)
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  async function sendCode(targetPhone: string) {
    setBusy(true)
    setError('')
    setDevCode(null)

    try {
      const res = await fetch('/api/auth/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: targetPhone, purpose }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        phone?: string
        cooldownSec?: number
        retryAfterSec?: number
        devCode?: string
      }

      if (!res.ok) {
        if (json.retryAfterSec) setCooldown(json.retryAfterSec)
        setError(json.error ?? 'Не вдалося надіслати SMS.')
        return
      }

      setSentPurpose(purpose)
      setNormalizedPhone(json.phone ?? targetPhone)
      setCooldown(json.cooldownSec ?? 60)
      if (json.devCode) setDevCode(json.devCode)
      setStep('code')
    } catch {
      setError('Помилка мережі. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSendSubmit(e: React.FormEvent) {
    e.preventDefault()
    await sendCode(phone)
  }

  async function handleVerifySubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')

    try {
      const res = await fetch('/api/auth/sms/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizedPhone || phone,
          code,
          purpose: sentPurpose,
          next: safeRedirect,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        phone?: string
        phoneVerifiedAt?: string
        phoneVerifiedVia?: 'sms'
        redirectTo?: string
        created?: boolean
      }

      if (!res.ok) {
        setError(json.error ?? 'Невірний код.')
        return
      }

      if (onCompleted) {
        onCompleted({
          phone: json.phone ?? normalizedPhone ?? phone,
          phoneVerifiedAt: json.phoneVerifiedAt,
          phoneVerifiedVia: json.phoneVerifiedVia ?? 'sms',
          redirectTo: sanitizeRedirectPath(json.redirectTo, safeRedirect),
          created: json.created,
        })
        return
      }

      // Full reload guarantees fresh SSR session cookies reach server components
      window.location.href = sanitizeRedirectPath(json.redirectTo, safeRedirect)
    } catch {
      setError('Помилка мережі. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={compact ? 'rounded-lg border bg-muted/30 p-3' : 'rounded-lg border p-4'}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <MessageSquare size={15} className="text-brand" />
          {purpose === 'verify_phone'
            ? 'Підтвердження номера по SMS'
            : purpose === 'signup'
              ? 'Реєстрація за SMS'
              : 'Вхід за SMS'}
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Закрити
          </button>
        )}
      </div>

      {step === 'phone' ? (
        <form onSubmit={handleSendSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={`sms-phone-${purpose}`} className="text-xs">
              Номер телефону
            </Label>
            <Input
              id={`sms-phone-${purpose}`}
              type="tel"
              placeholder="+380501234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              autoFocus
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <Button type="submit" size={compact ? 'sm' : 'default'} className="w-full" disabled={busy}>
            {busy ? 'Надсилання...' : 'Отримати SMS-код'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifySubmit} className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Надіслали 6-значний код на <span className="font-medium text-foreground">{normalizedPhone || phone}</span>.
          </p>

          {devCode && (
            <p className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
              Dev-режим (mock SMS): код <span className="font-mono font-bold">{devCode}</span>
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`sms-code-${purpose}`} className="text-xs">
              Код із SMS
            </Label>
            <Input
              id={`sms-code-${purpose}`}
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

          <Button
            type="submit"
            size={compact ? 'sm' : 'default'}
            className="w-full"
            disabled={busy || code.length !== 6}
          >
            {busy ? 'Перевірка...' : 'Підтвердити код'}
          </Button>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setStep('phone')
                setCode('')
                setError('')
                setDevCode(null)
              }}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft size={12} />
              Змінити номер
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => sendCode(normalizedPhone || phone)}
              className="text-brand hover:text-brand-dark disabled:cursor-not-allowed disabled:text-muted-foreground"
            >
              {cooldown > 0 ? `Повторити (${cooldown} с)` : 'Надіслати ще раз'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
