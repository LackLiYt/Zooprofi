'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, MessageSquare, Unlink } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { InlineEditable } from '@/components/inline-editable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  TelegramAuthButton,
  type TelegramCompletePayload,
} from '@/components/telegram-auth-button'
import { SmsAuthForm } from '@/components/sms-auth-form'
import { isSyntheticEmail } from '@/lib/telegram/phone'

type ContactsProps = {
  userId: string
  email: string
  phone: string | null
  phoneVerifiedAt?: string | null
  phoneVerifiedVia?: string | null
  telegramUsername?: string | null
  hasTelegram?: boolean
}

type ProfilePhoneSnapshot = {
  phone: string | null
  phone_verified_at: string | null
  phone_verified_via: string | null
  telegram_username: string | null
  telegram_user_id: number | null
}

export function Contacts({
  userId,
  email,
  phone,
  phoneVerifiedAt,
  phoneVerifiedVia,
  telegramUsername,
  hasTelegram,
}: ContactsProps) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [emailHint, setEmailHint] = useState('')
  const [currentPhone, setCurrentPhone] = useState(phone ?? '')
  const [verifiedAt, setVerifiedAt] = useState(phoneVerifiedAt ?? null)
  const [verifiedVia, setVerifiedVia] = useState(phoneVerifiedVia ?? null)
  const [tgUsername, setTgUsername] = useState(telegramUsername ?? null)
  const [linkedTelegram, setLinkedTelegram] = useState(Boolean(hasTelegram))
  const [unlinking, setUnlinking] = useState(false)
  const [showSmsVerify, setShowSmsVerify] = useState(false)

  const verifiedAtRef = useRef(verifiedAt)
  useEffect(() => {
    verifiedAtRef.current = verifiedAt
  }, [verifiedAt])

  const syntheticEmail = isSyntheticEmail(email)

  useEffect(() => {
    let active = true

    const applySnapshot = (row: Partial<ProfilePhoneSnapshot>) => {
      if (!active) return
      if ('phone' in row) setCurrentPhone(row.phone ?? '')
      if ('phone_verified_at' in row) setVerifiedAt(row.phone_verified_at ?? null)
      if ('phone_verified_via' in row) setVerifiedVia(row.phone_verified_via ?? null)
      if ('telegram_username' in row) setTgUsername(row.telegram_username ?? null)
      if ('telegram_user_id' in row) setLinkedTelegram(Boolean(row.telegram_user_id))
    }

    const refreshIfUnverified = async () => {
      if (!active || document.visibilityState !== 'visible' || verifiedAtRef.current) return
      const { data } = await supabase
        .from('profiles')
        .select('phone, phone_verified_at, phone_verified_via, telegram_username, telegram_user_id')
        .eq('id', userId)
        .maybeSingle()
      if (data && data.phone_verified_at) {
        applySnapshot(data as ProfilePhoneSnapshot)
        router.refresh()
      }
    }

    // Live updates via Supabase Realtime (works across tabs/devices/direct bot verification)
    const channel = supabase
      .channel(`profile-phone-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          applySnapshot(payload.new as Partial<ProfilePhoneSnapshot>)
          router.refresh()
        }
      )
      .subscribe()

    // Fallback when browser tab wakes up or regains focus
    document.addEventListener('visibilitychange', refreshIfUnverified)
    window.addEventListener('focus', refreshIfUnverified)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', refreshIfUnverified)
      window.removeEventListener('focus', refreshIfUnverified)
      void supabase.removeChannel(channel)
    }
  }, [supabase, userId, router])

  async function savePhone(value: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ phone: value })
      .eq('id', userId)
    if (error) throw new Error(error.message)
    if (value !== currentPhone) {
      // Postgres trigger also resets verification server-side
      setVerifiedAt(null)
      setVerifiedVia(null)
    }
    setCurrentPhone(value)
    router.refresh()
  }

  async function saveEmail(value: string) {
    if (value === email) return
    const { error } = await supabase.auth.updateUser(
      { email: value },
      {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/account`,
      }
    )
    if (error) throw new Error(error.message)
    setEmailHint(
      `На ${value} надіслано лист підтвердження. Перейдіть за посиланням у листі — пошта зміниться.`
    )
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
    <div className="divide-y">
      <InlineEditable
        label="Email"
        value={syntheticEmail ? '' : email}
        type="email"
        placeholder="Додайте email для чеків і сповіщень"
        required={!syntheticEmail}
        hint={
          emailHint ||
          (syntheticEmail
            ? 'Акаунт створено через Telegram або SMS — додайте реальний email, якщо потрібні листи про замовлення'
            : 'Після зміни на нову пошту прийде лист підтвердження')
        }
        onSave={saveEmail}
      />
      <div className="space-y-2 py-1">
        <InlineEditable
          label="Телефон"
          value={currentPhone}
          type="tel"
          placeholder="+380501234567"
          onSave={savePhone}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          {verifiedAt ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                <CheckCircle2 size={12} />
                Підтверджено
                {verifiedVia === 'telegram'
                  ? ' через Telegram'
                  : verifiedVia === 'sms'
                    ? ' через SMS'
                    : ''}
              </Badge>
              {tgUsername && (
                <span className="text-xs text-muted-foreground">@{tgUsername}</span>
              )}
              {linkedTelegram && !syntheticEmail && (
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
          ) : (
            <div className="w-full space-y-2">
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
        </div>
      </div>
    </div>
  )
}
