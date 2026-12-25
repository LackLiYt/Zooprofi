'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, MessageSquare, SquarePen, Unlink } from 'lucide-react'
import { useClerk } from '@clerk/nextjs'
import { updateContactPhone } from '@/lib/account/actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  TelegramAuthButton,
  type TelegramCompletePayload,
} from '@/components/telegram-auth-button'
import { SmsAuthForm } from '@/components/sms-auth-form'
import {
  formatPhoneDisplay,
  isSyntheticEmail,
  isSyntheticTelegramEmail,
  normalizePhoneE164,
} from '@/lib/telegram/phone'

type ContactsProps = {
  userId: string
  email: string
  phone: string | null
  phoneVerifiedAt?: string | null
  phoneVerifiedVia?: string | null
  telegramUsername?: string | null
  hasTelegram?: boolean
}

export function Contacts({
  email,
  phone,
  phoneVerifiedAt,
  phoneVerifiedVia,
  telegramUsername,
  hasTelegram,
}: ContactsProps) {
  const router = useRouter()
  const { openUserProfile } = useClerk()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [emailHint, setEmailHint] = useState('')

  const [currentPhone, setCurrentPhone] = useState(phone ?? '')
  const [verifiedAt, setVerifiedAt] = useState(phoneVerifiedAt ?? null)
  const [verifiedVia, setVerifiedVia] = useState(phoneVerifiedVia ?? null)
  const [tgUsername, setTgUsername] = useState(telegramUsername ?? null)
  const [linkedTelegram, setLinkedTelegram] = useState(Boolean(hasTelegram))
  const [unlinking, setUnlinking] = useState(false)
  const [showSmsVerify, setShowSmsVerify] = useState(false)

  const syntheticEmail = isSyntheticEmail(email)
  const [draftPhone, setDraftPhone] = useState(currentPhone)
  const [draftEmail, setDraftEmail] = useState(syntheticEmail ? '' : email)

  // shortcut: no Realtime after Clerk cutover; throttled refresh on focus picks up out-of-band (Telegram bot) verification.
  useEffect(() => {
    let lastRefreshAt = Date.now()
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRefreshAt < 15_000) return
      lastRefreshAt = Date.now()
      router.refresh()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [router])

  function startEdit() {
    setDraftPhone(currentPhone)
    setDraftEmail(syntheticEmail ? '' : email)
    setError('')
    setEditing(true)
  }

  async function handleSaveContacts(e: React.FormEvent) {
    e.preventDefault()
    const rawPhone = draftPhone.trim()
    const nextEmail = draftEmail.trim()

    let nextPhone = ''
    if (rawPhone) {
      const normalized = normalizePhoneE164(rawPhone)
      if (!normalized) {
        setError('Вкажіть коректний номер телефону (наприклад, +380501234567).')
        return
      }
      nextPhone = normalized
    }

    if (!syntheticEmail && !nextEmail) {
      setError('Email не може бути порожнім.')
      return
    }

    setSaving(true)
    setError('')

    try {
      if (nextPhone !== currentPhone) {
        const phoneResult = await updateContactPhone(nextPhone)
        if (!phoneResult.ok) throw new Error(phoneResult.error)
        setVerifiedAt(null)
        setVerifiedVia(null)
        setCurrentPhone(nextPhone)
      }

      if (nextEmail && nextEmail !== email) {
        // shortcut: email now lives in Clerk; open its profile UI instead of a custom change flow.
        setEmailHint('Зміну email виконуйте у вікні профілю Clerk.')
        void openUserProfile()
      }

      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка збереження')
    } finally {
      setSaving(false)
    }
  }

  function handleTelegramVerified(payload: TelegramCompletePayload) {
    if (payload.phone) setCurrentPhone(payload.phone)
    setVerifiedAt(payload.phoneVerifiedAt ?? new Date().toISOString())
    setVerifiedVia(payload.phoneVerifiedVia ?? 'telegram')
    if (payload.telegramUsername !== undefined) setTgUsername(payload.telegramUsername)
    setLinkedTelegram(payload.hasTelegram ?? true)
    router.refresh()
  }

  async function handleUnlinkTelegram() {
    if (!window.confirm('Відвʼязати Telegram від цього акаунта?')) return
    setUnlinking(true)
    try {
      const res = await fetch('/api/telegram/unlink', { method: 'POST' })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(json.error ?? 'Помилка відвʼязки Telegram')
      setLinkedTelegram(false)
      setTgUsername(null)
      router.refresh()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка')
    } finally {
      setUnlinking(false)
    }
  }

  return (
    <section aria-labelledby="contacts-heading">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="contacts-heading" className="text-base font-semibold text-foreground">
          Контакти
        </h2>
        {!editing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-dark transition-opacity hover:opacity-75"
          >
            <SquarePen size={14} />
            Редагувати
          </button>
        )}
      </div>

      {editing ? (
        <form
          onSubmit={handleSaveContacts}
          className="max-w-lg space-y-4 rounded-xl border bg-muted/20 p-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="ct-phone" className="text-xs">
              Номер телефону
            </Label>
            <Input
              id="ct-phone"
              type="tel"
              placeholder="+380501234567"
              value={draftPhone}
              onChange={(e) => setDraftPhone(e.target.value)}
            />
            {verifiedAt && draftPhone.trim() !== currentPhone && (
              <p className="text-[11px] text-muted-foreground">
                При зміні номера попереднє підтвердження буде скинуто.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ct-email" className="text-xs">
              Email
            </Label>
            <Input
              id="ct-email"
              type="email"
              placeholder="Додайте email для чеків і сповіщень"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              required={!syntheticEmail}
            />
            <p className="text-[11px] text-muted-foreground">
              {syntheticEmail
                ? 'Акаунт створено через Telegram або SMS — додайте реальний email, якщо потрібні листи про замовлення.'
                : 'Після зміни на нову пошту прийде лист підтвердження.'}
            </p>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="bg-brand text-text-on-brand hover:bg-brand-dark hover:text-white"
            >
              {saving ? 'Збереження...' : 'Зберегти'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Скасувати
            </Button>
          </div>
        </form>
      ) : (
        <dl className="space-y-3 text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-6">
            <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Номер телефону</dt>
            <dd className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={currentPhone ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                  {currentPhone ? formatPhoneDisplay(currentPhone) : 'Не вказано'}
                </span>
                {verifiedAt && (
                  <Badge variant="default" className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                    <CheckCircle2 size={12} />
                    Підтверджено
                    {verifiedVia === 'telegram'
                      ? ' через Telegram'
                      : verifiedVia === 'sms'
                        ? ' через SMS'
                        : ''}
                  </Badge>
                )}
                {linkedTelegram && tgUsername && (
                  <span className="text-xs text-muted-foreground">@{tgUsername}</span>
                )}
                {linkedTelegram && !isSyntheticTelegramEmail(email) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={unlinking}
                    onClick={handleUnlinkTelegram}
                    className="gap-1 text-muted-foreground"
                  >
                    <Unlink size={12} />
                    Відв&apos;язати
                  </Button>
                )}
              </div>

              {!verifiedAt && (
                <div className="w-full max-w-md space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <TelegramAuthButton
                      purpose="verify_phone"
                      redirectTo="/account"
                      variant="outline"
                      size="xs"
                      className="w-fit"
                      onCompleted={handleTelegramVerified}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="w-fit gap-1.5"
                      onClick={() => setShowSmsVerify((v) => !v)}
                    >
                      <MessageSquare size={12} />
                      Підтвердити по SMS
                    </Button>
                  </div>
                  {showSmsVerify && (
                    <SmsAuthForm
                      purpose="verify_phone"
                      initialPhone={currentPhone}
                      onCancel={() => setShowSmsVerify(false)}
                      compact
                      onCompleted={(payload) => {
                        if (payload.phone) setCurrentPhone(payload.phone)
                        setVerifiedAt(payload.phoneVerifiedAt ?? new Date().toISOString())
                        setVerifiedVia('sms')
                        setShowSmsVerify(false)
                        router.refresh()
                      }}
                    />
                  )}
                </div>
              )}
            </dd>
          </div>

          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-6">
            <dt className="text-muted-foreground sm:w-44 sm:shrink-0">Email</dt>
            <dd className="min-w-0 flex-1 space-y-1">
              <p className={!syntheticEmail && email ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                {!syntheticEmail && email ? email : 'Не вказано'}
              </p>
              {(emailHint || syntheticEmail) && (
                <p className="text-xs text-muted-foreground">
                  {emailHint ||
                    'Акаунт створено через Telegram або SMS — натисніть «Редагувати», щоб додати реальний email для листів про замовлення.'}
                </p>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}
