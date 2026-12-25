'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Loader2, Send, X } from 'lucide-react'
import { useSignIn } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export interface TelegramCompletePayload {
  ok?: boolean
  ticket?: string
  redirectTo?: string
  phone?: string | null
  phoneVerifiedAt?: string | null
  phoneVerifiedVia?: string | null
  telegramUsername?: string | null
  hasTelegram?: boolean
  error?: string
}

interface TelegramAuthButtonProps {
  purpose: 'login' | 'signup' | 'verify_phone' | 'link_account'
  redirectTo?: string
  label?: string
  variant?: 'outline' | 'default' | 'secondary'
  size?: 'default' | 'sm' | 'xs'
  className?: string
  onCompleted?: (payload: TelegramCompletePayload) => void
}

interface ActiveSession {
  token: string
  deepLink: string
  botUsername: string
  expiresAt: string
}

export function TelegramAuthButton({
  purpose,
  redirectTo = '/',
  label,
  variant = 'outline',
  size = 'default',
  className,
  onCompleted,
}: TelegramAuthButtonProps) {
  const { signIn } = useSignIn()
  const safeRedirect = sanitizeRedirectPath(redirectTo, '/')
  const [session, setSession] = useState<ActiveSession | null>(null)
  const [status, setStatus] = useState<'idle' | 'starting' | 'waiting' | 'completing' | 'done' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const completingRef = useRef(false)
  const onCompletedRef = useRef(onCompleted)
  const signInRef = useRef(signIn)

  useEffect(() => {
    onCompletedRef.current = onCompleted
    signInRef.current = signIn
  }, [onCompleted, signIn])

  const defaultLabel =
    purpose === 'verify_phone' || purpose === 'link_account'
      ? 'Підтвердити через Telegram'
      : 'Продовжити через Telegram'

  useEffect(() => {
    if (!session || status !== 'waiting') return
    let cancelled = false
    let backoffUntil = 0

    const poll = async (force = false) => {
      if (cancelled || completingRef.current) return
      if (!force && document.hidden) return
      if (Date.now() < backoffUntil) return
      try {
        const res = await fetch(`/api/telegram/status?token=${encodeURIComponent(session.token)}`, {
          cache: 'no-store',
        })
        if (res.status === 429) {
          backoffUntil = Date.now() + 15_000
          return
        }
        if (!res.ok) return

        const json = (await res.json()) as { status?: string; errorMessage?: string | null }
        if (cancelled) return

        if (json.status === 'completed' && !completingRef.current) {
          completingRef.current = true
          setStatus('completing')
          const completeRes = await fetch('/api/telegram/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: session.token }),
          })
          const completeJson = (await completeRes.json().catch(() => ({}))) as TelegramCompletePayload
          if (cancelled) return

          if (!completeRes.ok || !completeJson.ok) {
            setStatus('error')
            setError(completeJson.error ?? 'Не вдалося завершити вхід')
            completingRef.current = false
            return
          }

          if (onCompletedRef.current) {
            setStatus('done')
            onCompletedRef.current(completeJson)
          } else if (completeJson.ticket) {
            const { error: ticketError } = await signInRef.current.ticket({ ticket: completeJson.ticket })
            if (ticketError) {
              setStatus('error')
              setError('Не вдалося завершити вхід через Telegram')
              completingRef.current = false
              return
            }
            // Clerk v7 requires finalize() to promote a completed ticket sign-in into an active session.
            const { error: finalizeError } = await signInRef.current.finalize()
            if (finalizeError) {
              setStatus('error')
              setError('Не вдалося активувати сесію після входу через Telegram')
              completingRef.current = false
              return
            }
            setStatus('done')
            window.location.href = sanitizeRedirectPath(completeJson.redirectTo, safeRedirect)
          } else {
            setStatus('done')
            window.location.href = sanitizeRedirectPath(completeJson.redirectTo, safeRedirect)
          }
        } else if (json.status === 'expired') {
          setStatus('error')
          setError('Термін дії посилання минув (10 хв). Спробуйте ще раз.')
        } else if (json.status === 'failed') {
          setStatus('error')
          setError(json.errorMessage ?? 'Не вдалося підтвердити номер у Telegram.')
        }
      } catch {
        // Transient network error — keep polling until TTL expires
      }
    }

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void poll(true)
      }
    }

    void poll(true)
    const interval = setInterval(() => void poll(false), 3000)
    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('focus', handleResume)

    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('focus', handleResume)
    }
  }, [session, status, safeRedirect])

  async function startSession() {
    completingRef.current = false
    setStatus('starting')
    setError(null)
    try {
      const res = await fetch('/api/telegram/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose, redirectTo: safeRedirect }),
      })
      const json = (await res.json()) as ActiveSession & { error?: string }
      if (!res.ok || !json.deepLink) {
        throw new Error(json.error ?? 'Не вдалося запустити підтвердження Telegram')
      }
      setSession(json)
      setStatus('waiting')
      window.open(json.deepLink, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Помилка підключення до Telegram')
    }
  }

  function reset() {
    completingRef.current = false
    setSession(null)
    setStatus('idle')
    setError(null)
  }

  async function copyLink() {
    if (!session) return
    try {
      if (!navigator.clipboard?.writeText) return
      await navigator.clipboard.writeText(session.deepLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked in non-secure context
    }
  }

  if (session && (status === 'waiting' || status === 'completing' || status === 'done')) {
    const doneLabel =
      purpose === 'verify_phone' || purpose === 'link_account'
        ? 'Номер підтверджено!'
        : 'Готово! Входимо…'
    const completingLabel =
      purpose === 'verify_phone' || purpose === 'link_account'
        ? 'Зберігаємо підтвердження…'
        : 'Завершуємо авторизацію…'

    return (
      <div className="space-y-2.5 rounded-lg border bg-sky-50/70 p-3 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-sky-900">
            {status === 'done' ? (
              <Check size={16} className="text-emerald-600" />
            ) : (
              <Loader2 size={16} className="animate-spin text-sky-600" />
            )}
            <span>
              {status === 'done'
                ? doneLabel
                : status === 'completing'
                  ? completingLabel
                  : 'Очікуємо підтвердження в Telegram…'}
            </span>
          </div>
          {status === 'waiting' && (
            <button
              type="button"
              onClick={reset}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Скасувати"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <p className="text-xs text-sky-900/80">
          У боті <strong>@{session.botUsername}</strong> натисніть <strong>«Start»</strong>, а потім кнопку{' '}
          <strong>«Поділитися номером телефону»</strong>.
        </p>

        <div className="flex flex-wrap gap-2">
          <a
            href={session.deepLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-sky-600 px-3 text-xs font-medium text-white hover:bg-sky-700"
          >
            <ExternalLink size={12} />
            Відкрити Telegram
          </a>
          <Button type="button" variant="outline" size="xs" onClick={copyLink} className="gap-1">
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Скопійовано' : 'Копіювати посилання'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={status === 'starting'}
        onClick={startSession}
        className={className ? `gap-2 ${className}` : 'w-full gap-2'}
      >
        {status === 'starting' ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Send size={15} className="text-sky-600" />
        )}
        {label ?? defaultLabel}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
