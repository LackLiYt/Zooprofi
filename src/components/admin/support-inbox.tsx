'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Bot, CheckCircle2, Headset, Send, User } from 'lucide-react'
import {
  assignSupportTicket,
  closeSupportTicket,
  getSupportMessages,
  replySupportTicket,
  type AdminSupportMessageRow,
  type AdminSupportTicketRow,
} from '@/lib/admin/actions'
import { formatKyivDateTime } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

type FilterKey = 'all' | 'waiting_human' | 'human_active' | 'ai_active' | 'closed'

const STATUS_META: Record<
  AdminSupportTicketRow['status'],
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  waiting_human: { label: 'Очікує менеджера', variant: 'destructive' },
  human_active: { label: 'У роботі', variant: 'default' },
  ai_active: { label: 'AI-діалог', variant: 'secondary' },
  closed: { label: 'Закрито', variant: 'outline' },
}

export function SupportInbox({
  tickets,
  initialTicketId,
  initialMessages,
  aiEnabled,
}: {
  tickets: AdminSupportTicketRow[]
  initialTicketId: string | null
  initialMessages: AdminSupportMessageRow[]
  aiEnabled: boolean
}) {
  const router = useRouter()
  const [filter, setFilter] = useState<FilterKey>('all')
  const [selectedId, setSelectedId] = useState<string | null>(initialTicketId)
  const [messages, setMessages] = useState<AdminSupportMessageRow[]>(initialMessages)
  const [draft, setDraft] = useState('')
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const filtered = tickets.filter((t) => (filter === 'all' ? true : t.status === filter))
  const selected = tickets.find((t) => t.id === selectedId) ?? null

  async function selectTicket(id: string) {
    setSelectedId(id)
    setError(null)
    setLoadingMsgs(true)
    try {
      const data = await getSupportMessages(id)
      setMessages(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося завантажити повідомлення')
    } finally {
      setLoadingMsgs(false)
    }
  }

  function handleSend() {
    if (!selected || !draft.trim()) return
    const text = draft.trim()
    setError(null)
    startTransition(async () => {
      try {
        await replySupportTicket(selected.id, text)
        setDraft('')
        const updated = await getSupportMessages(selected.id)
        setMessages(updated)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не вдалося надіслати відповідь')
      }
    })
  }

  function handleAssign() {
    if (!selected) return
    setError(null)
    startTransition(async () => {
      try {
        await assignSupportTicket(selected.id)
        const updated = await getSupportMessages(selected.id)
        setMessages(updated)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Помилка призначення')
      }
    })
  }

  function handleClose() {
    if (!selected) return
    setError(null)
    startTransition(async () => {
      try {
        await closeSupportTicket(selected.id)
        const updated = await getSupportMessages(selected.id)
        setMessages(updated)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Помилка закриття')
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', `Усі (${tickets.length})`],
              ['waiting_human', `Очікують (${tickets.filter((t) => t.status === 'waiting_human').length})`],
              ['human_active', `У роботі (${tickets.filter((t) => t.status === 'human_active').length})`],
              ['ai_active', `AI (${tickets.filter((t) => t.status === 'ai_active').length})`],
              ['closed', `Закриті (${tickets.filter((t) => t.status === 'closed').length})`],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? 'default' : 'outline'}
              onClick={() => setFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        <Badge variant={aiEnabled ? 'outline' : 'secondary'} className="gap-1.5">
          <Bot size={12} />
          {aiEnabled ? 'OpenRouter AI активний' : 'AI вимкнено (потрібен OPENROUTER_API_KEY)'}
        </Badge>
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="max-h-[70vh] space-y-2 overflow-y-auto rounded-lg border bg-card p-2">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Звернень немає.</p>
          ) : (
            filtered.map((t) => {
              const meta = STATUS_META[t.status]
              const isSelected = t.id === selectedId
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void selectTicket(t.id)}
                  className={`w-full rounded-md border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-primary bg-accent/60'
                      : 'border-transparent hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      {t.telegram_username ? `@${t.telegram_username}` : `#${t.id.slice(0, 8)}`}
                    </span>
                    <Badge variant={meta.variant} className="shrink-0 text-[10px]">
                      {meta.label}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {t.subject || 'Без теми'}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{formatKyivDateTime(t.last_message_at)}</span>
                    <span>AI: {t.ai_turns}</span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        <div className="flex min-h-[520px] flex-col rounded-lg border bg-card">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
              Оберіть звернення зліва, щоб переглянути історію та відповісти в Telegram.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">
                      {selected.telegram_username
                        ? `@${selected.telegram_username}`
                        : `Клієнт #${selected.id.slice(0, 8)}`}
                    </h2>
                    <Badge variant={STATUS_META[selected.status].variant}>
                      {STATUS_META[selected.status].label}
                    </Badge>
                  </div>
                  {selected.escalation_reason && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Причина передачі: {selected.escalation_reason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {selected.status !== 'human_active' && selected.status !== 'closed' && (
                    <Button size="sm" variant="outline" disabled={isPending} onClick={handleAssign}>
                      <Headset size={14} className="mr-1.5" /> Взяти в роботу
                    </Button>
                  )}
                  {selected.status !== 'closed' && (
                    <Button size="sm" variant="outline" disabled={isPending} onClick={handleClose}>
                      <CheckCircle2 size={14} className="mr-1.5" /> Закрити
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[48vh]">
                {loadingMsgs ? (
                  <p className="text-center text-sm text-muted-foreground">Завантаження…</p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-sm text-muted-foreground">Повідомлень ще немає.</p>
                ) : (
                  messages.map((m) => {
                    if (m.sender_type === 'system') {
                      return (
                        <div key={m.id} className="text-center text-xs text-muted-foreground">
                          — {m.body} ({formatKyivDateTime(m.created_at)}) —
                        </div>
                      )
                    }

                    const isUser = m.sender_type === 'user'
                    const isAi = m.sender_type === 'ai'
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                            isUser
                              ? 'bg-muted text-foreground'
                              : isAi
                                ? 'border border-amber-200 bg-amber-50 text-foreground'
                                : 'bg-primary text-primary-foreground'
                          }`}
                        >
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] opacity-75">
                            {isUser ? (
                              <>
                                <User size={11} /> Клієнт
                              </>
                            ) : isAi ? (
                              <>
                                <Bot size={11} /> AI{m.model ? ` · ${m.model}` : ''}
                              </>
                            ) : (
                              <>
                                <Headset size={11} /> Менеджер
                              </>
                            )}
                          </div>
                          {m.body}
                        </div>
                        <span className="mt-1 text-[10px] text-muted-foreground">
                          {formatKyivDateTime(m.created_at)}
                          {isAi && m.tokens_in != null && m.tokens_out != null
                            ? ` · ${m.tokens_in}/${m.tokens_out} tok`
                            : ''}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="border-t p-3 space-y-2">
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault()
                      handleSend()
                    }
                  }}
                  placeholder="Напишіть відповідь клієнту в Telegram… (Ctrl+Enter — надіслати)"
                  rows={3}
                  disabled={isPending}
                />
                <div className="flex justify-end">
                  <Button size="sm" disabled={isPending || !draft.trim()} onClick={handleSend}>
                    <Send size={14} className="mr-1.5" /> Надіслати в Telegram
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
