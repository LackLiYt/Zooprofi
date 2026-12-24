'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, ClipboardPaste } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

const PLACEHOLDER = `15% до 10.03
ВІСКАС пауч (окрім домашня птиця соус, яловичина соус)

40% до закінчення залишків
ПЕТІМПЕКС

10% на постійній основі
ФАРМІНА`

export function TextPasteModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  async function handleParse() {
    if (!text.trim()) {
      setError('Вставте текст із акціями')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/imports/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const json = (await res.json()) as { batchId?: string; error?: string }
      if (!res.ok || !json.batchId) {
        throw new Error(json.error ?? 'Помилка розбору тексту')
      }
      onClose()
      router.push(`/admin/promotions/import?batch=${json.batchId}&from=/admin/promotions`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка розбору')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl rounded-xl border bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ClipboardPaste size={18} className="text-amber-500" />
            <h2 className="font-semibold">Швидка вставка тексту акцій</h2>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Закрити">
            <X size={16} />
          </Button>
        </div>

        <div className="space-y-3 p-5">
          <p className="text-sm text-muted-foreground">
            Скопіюйте список акцій прямо з Telegram, Viber або Excel. Бойові ціни НЕ зміняться —
            спочатку відкриється екран перевірки.
          </p>
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          <Textarea
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={PLACEHOLDER}
            className="font-mono text-xs"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Скасувати
            </Button>
            <Button onClick={handleParse} disabled={busy}>
              {busy ? 'Розбір…' : 'Розібрати і перевірити'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
