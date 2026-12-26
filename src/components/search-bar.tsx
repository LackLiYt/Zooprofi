'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Mic, X } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'

interface Suggestion {
  id: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  currency?: string | null
  image: string | null
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike
  webkitSpeechRecognition?: new () => SpeechRecognitionLike
}

const subscribeNoop = () => () => {}
function getVoiceSupported() {
  const w = window as SpeechWindow
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export function SearchBar({ defaultValue = '' }: { defaultValue?: string }) {
  const router = useRouter()
  const [value, setValue] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [searchedQuery, setSearchedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const voiceSupported = useSyncExternalStore(subscribeNoop, getVoiceSupported, () => false)
  const [listening, setListening] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const query = value.trim()

  useEffect(() => {
    if (query.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = (await res.json()) as { items?: Suggestion[] }
        if (controller.signal.aborted) return
        setItems(Array.isArray(data.items) ? data.items : [])
        setSearchedQuery(query)
        setOpen(true)
        setActiveIndex(-1)
      } catch {
        /* aborted or offline */
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  function selectItem(item: Suggestion) {
    setOpen(false)
    setActiveIndex(-1)
    router.push(`/products/${item.slug}`)
  }

  function resetSearch() {
    setValue('')
    setItems([])
    setOpen(false)
    setSearchedQuery('')
    inputRef.current?.focus()
  }

  function startVoice() {
    const w = window as SpeechWindow
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Recognition || listening) return
    try {
      const recognition = new Recognition()
      recognition.lang = 'uk-UA'
      recognition.interimResults = false
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim()
        if (!transcript) return
        setValue(transcript)
        setOpen(true)
        setTimeout(() => inputRef.current?.form?.requestSubmit(), 0)
      }
      recognition.onerror = () => setListening(false)
      recognition.onend = () => setListening(false)
      setListening(true)
      recognition.start()
    } catch {
      setListening(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
        setActiveIndex(-1)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        setActiveIndex(items.length > 0 ? 0 : -1)
      } else if (items.length > 0) {
        setActiveIndex((i) => (i + 1) % items.length)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (open && items.length > 0) {
        setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1))
      }
      return
    }
    if (e.key === 'Enter' && open && activeIndex >= 0 && items[activeIndex]) {
      e.preventDefault()
      selectItem(items[activeIndex])
    }
  }

  const showEmpty = open && query.length >= 2 && !loading && searchedQuery === query && items.length === 0

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <input
        ref={inputRef}
        type="search"
        name="q"
        value={value}
        onChange={(e) => {
          const next = e.target.value
          setValue(next)
          setOpen(true)
          setActiveIndex(-1)
          if (next.trim().length < 2) {
            setItems([])
            setSearchedQuery('')
            setLoading(false)
          }
        }}
        onFocus={() => {
          if (query.length >= 2) setOpen(true)
        }}
        onClick={() => {
          if (query.length >= 2) setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-expanded={open && query.length >= 2}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
        }
        aria-label="Пошук товарів"
        placeholder="Пошук товарів..."
        autoComplete="off"
        enterKeyHint="search"
        className="h-11 w-full rounded-lg border border-input bg-background px-3 pr-12 text-base outline-none focus:ring-2 focus:ring-brand/30"
      />
      {voiceSupported && (
        <button
          type="button"
          onClick={startVoice}
          aria-label="Голосовий пошук"
          aria-pressed={listening}
          className={cn(
            'absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg transition-colors',
            listening ? 'text-brand-dark' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Mic size={18} aria-hidden="true" />
        </button>
      )}

      {open && query.length >= 2 && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border bg-card shadow-lg">
          {items.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              className="max-h-[min(50dvh,20rem)] overflow-y-auto overscroll-contain py-1"
            >
              {items.map((item, idx) => (
                <li
                  key={item.id}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      selectItem(item)
                    }}
                    onClick={() => selectItem(item)}
                    className={cn(
                      'flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted',
                      idx === activeIndex && 'bg-muted'
                    )}
                  >
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt=""
                        width={40}
                        height={40}
                        className="size-10 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <span className="size-10 shrink-0 rounded bg-muted" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="shrink-0 text-sm font-semibold">
                      {formatPrice(item.price, item.currency ?? 'UAH')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 text-sm text-muted-foreground">
              {showEmpty ? (
                <>
                  <p>Нічого не знайдено за запитом «{query}».</p>
                  <button
                    type="button"
                    onClick={resetSearch}
                    className="mt-1 inline-flex min-h-11 items-center gap-1 font-medium text-brand-dark underline"
                  >
                    <X size={14} aria-hidden="true" />
                    Скинути
                  </button>
                </>
              ) : (
                <p>Шукаємо…</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
