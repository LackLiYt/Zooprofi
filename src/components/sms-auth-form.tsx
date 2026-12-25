'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { MessageSquare, ArrowLeft } from 'lucide-react'
import { useUser } from '@clerk/nextjs'
import type { PhoneNumberResource } from '@clerk/shared/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { sanitizeRedirectPath } from '@/lib/security/redirect'
import { normalizePhoneE164 } from '@/lib/telegram/phone'
import { syncVerifiedPhone } from '@/lib/account/actions'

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

function clerkErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'errors' in err) {
    const errors = (err as { errors?: Array<{ longMessage?: string; message?: string }> }).errors
    const first = errors?.[0]
    if (first) return first.longMessage ?? first.message ?? 'Помилка Clerk'
  }
  return err instanceof Error ? err.message : 'Помилка мережі. Спробуйте ще раз.'
}

export function SmsAuthForm({
  purpose,
  initialPhone = '',
  redirectTo = '/',
  onCompleted,
  onCancel,
  compact = false,
}: SmsAuthFormProps) {
  const { user } = useUser()
  const safeRedirect = sanitizeRedirectPath(redirectTo, '/')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState(initialPhone)
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const phoneResourceRef = useRef<PhoneNumberResource | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((p) => (p <= 1 ? 0 : p - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  // shortcut: phone sign-in/sign-up is handled by Clerk's <SignIn>/<SignUp> (phone_code); this form only verifies a phone on a signed-in account.
  if (purpose !== 'verify_phone') {
    return (
      <div className={compact ? 'rounded-lg border bg-muted/30 p-3' : 'rounded-lg border p-4'}>
        <p className="mb-3 text-sm text-muted-foreground">
          Вхід і реєстрація за номером телефону доступні на сторінці входу Clerk.
        </p>
        <Button nativeButton={false} render={<Link href={`/login?redirect=${encodeURIComponent(safeRedirect)}`} />}>
          Продовжити
        </Button>
      </div>
    )
  }

  async function sendCode(targetPhone: string) {
    if (!user) {
      setError('Потрібно увійти в акаунт')
      return
    }
    const normalized = normalizePhoneE164(targetPhone)
    if (!normalized) {
      setError('Вкажіть коректний номер телефону (наприклад, +380501234567).')
      return
    }
    setBusy(true)
    setError('')
    try {
      const existing =
        user.phoneNumbers.find((p) => p.phoneNumber === normalized) ?? null
      let resource = existing
      if (resource?.verification?.status === 'verified') {
        // Already verified in Clerk (e.g. previous Supabase sync failed); retry sync cleanly.
        const synced = await syncVerifiedPhone(normalized, 'sms')
        if (!synced.ok) {
          setError(synced.error)
          return
        }
        onCompleted?.({
          phone: normalized,
          phoneVerifiedAt: new Date().toISOString(),
          phoneVerifiedVia: 'sms',
          redirectTo: safeRedirect,
        })
        return
      }
      if (!resource) resource = await user.createPhoneNumber({ phoneNumber: normalized })
      await resource.prepareVerification()
      phoneResourceRef.current = resource
      setNormalizedPhone(normalized)
      setCooldown(60)
      setStep('code')
    } catch (err) {
      setError(clerkErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifySubmit(e: React.FormEvent) {
    e.preventDefault()
    const resource = phoneResourceRef.current
    if (!resource) return
    setBusy(true)
    setError('')
    try {
      await resource.attemptVerification({ code })
      const result = await syncVerifiedPhone(normalizedPhone, 'sms')
      if (!result.ok) throw new Error(result.error)
      onCompleted?.({
        phone: normalizedPhone,
        phoneVerifiedAt: new Date().toISOString(),
        phoneVerifiedVia: 'sms',
        redirectTo: safeRedirect,
      })
    } catch (err) {
      setError(clerkErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={compact ? 'rounded-lg border bg-muted/30 p-3' : 'rounded-lg border p-4'}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <MessageSquare size={15} className="text-brand" />
          Підтвердження номера по SMS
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
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendCode(phone)
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="sms-phone-verify_phone" className="text-xs">
              Номер телефону
            </Label>
            <Input
              id="sms-phone-verify_phone"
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
            Надіслали 6-значний код на <span className="font-medium text-foreground">{normalizedPhone}</span>.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="sms-code-verify_phone" className="text-xs">
              Код із SMS
            </Label>
            <Input
              id="sms-code-verify_phone"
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
          <Button type="submit" size={compact ? 'sm' : 'default'} className="w-full" disabled={busy || code.length !== 6}>
            {busy ? 'Перевірка...' : 'Підтвердити код'}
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
