'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ArrowRight, Mic, Search, X } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface SuggestionItem {
  id: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  currency?: string | null
  image: string | null
}

export interface SuggestedCategory {
  slug: string
  name: string
  label: string
}

type OptionEntry =
  | { kind: 'query'; value: string; href: string }
  | { kind: 'category'; category: SuggestedCategory; href: string }
  | { kind: 'product'; item: SuggestionItem; href: string }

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

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const idx = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (idx === -1) return <span className="font-semibold">{text}</span>
  const before = text.slice(0, idx)
  const match = text.slice(idx, idx + query.length)
  const after = text.slice(idx + query.length)
  return (
    <>
      {before && <span className="font-semibold">{before}</span>}
      <span className="font-normal text-muted-foreground">{match}</span>
      {after && <span className="font-semibold">{after}</span>}
    </>
  )
}

export function SearchBar({
  defaultValue = '',
  variant = 'default',
  placeholder = 'Пошук товару, бренду або артикулу...',
}: {
  defaultValue?: string
  variant?: 'default' | 'header'
  placeholder?: string
}) {
  const router = useRouter()
  const [value, setValue] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [categories, setCategories] = useState<SuggestedCategory[]>([])
  const [items, setItems] = useState<SuggestionItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [searchedQuery, setSearchedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const voiceSupported = useSyncExternalStore(subscribeNoop, getVoiceSupported, () => false)
  const [listening, setListening] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const query = value.trim()

  const options = useMemo<OptionEntry[]>(() => {
    const out: OptionEntry[] = []
    for (const s of suggestions) {
      out.push({ kind: 'query', value: s, href: `/search?q=${encodeURIComponent(s)}` })
    }
    for (const c of categories) {
      out.push({
        kind: 'category',
        category: c,
        href: `/search?q=${encodeURIComponent(searchedQuery || query)}&category=${encodeURIComponent(c.slug)}`,
      })
    }
    for (const item of items) {
      out.push({ kind: 'product', item, href: `/products/${item.slug}` })
    }
    return out
  }, [suggestions, categories, items, searchedQuery, query])

  useEffect(() => {
    if (query.length < 1) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = (await res.json()) as {
          suggestions?: string[]
          categories?: SuggestedCategory[]
          items?: SuggestionItem[]
          totalCount?: number
        }
        if (controller.signal.aborted) return
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : [])
        setCategories(Array.isArray(data.categories) ? data.categories : [])
        setItems(Array.isArray(data.items) ? data.items : [])
        setTotalCount(typeof data.totalCount === 'number' ? data.totalCount : 0)
        setSearchedQuery(query)
        setOpen(true)
        setActiveIndex(-1)
      } catch {
        /* aborted or offline */
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 200)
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

  function navigateTo(entry: OptionEntry) {
    setOpen(false)
    setActiveIndex(-1)
    if (entry.kind === 'query') {
      setValue(entry.value)
    }
    router.push(entry.href)
  }

  function resetSearch() {
    setValue('')
    setSuggestions([])
    setCategories([])
    setItems([])
    setTotalCount(0)
    setOpen(false)
    setSearchedQuery('')
    setActiveIndex(-1)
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
        setActiveIndex(options.length > 0 ? 0 : -1)
      } else if (options.length > 0) {
        setActiveIndex((i) => (i + 1) % options.length)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (open && options.length > 0) {
        setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1))
      }
      return
    }
    if (e.key === 'Enter' && open && activeIndex >= 0 && options[activeIndex]) {
      e.preventDefault()
      navigateTo(options[activeIndex])
    }
  }

  const hasResults = suggestions.length > 0 || categories.length > 0 || items.length > 0
  const showEmpty = open && query.length >= 1 && !loading && searchedQuery === query && !hasResults
  const isHeader = variant === 'header'
  const showClear = value.length > 0
  const rightPadding = showClear && voiceSupported ? 'pr-20' : showClear || voiceSupported ? 'pr-11' : 'pr-3'

  const categoryOffset = suggestions.length
  const productOffset = suggestions.length + categories.length

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <div className="relative flex items-center">
        <Search
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 text-muted-foreground"
        />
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
            if (next.trim().length < 1) {
              setSuggestions([])
              setCategories([])
              setItems([])
              setTotalCount(0)
              setSearchedQuery('')
              setLoading(false)
            }
          }}
          onFocus={() => {
            if (query.length >= 1) setOpen(true)
          }}
          onClick={() => {
            if (query.length >= 1) setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={open && query.length >= 1}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          aria-label="Пошук товарів"
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          className={cn(
            'w-full pl-10 text-foreground outline-none placeholder:text-muted-foreground transition-shadow [&::-webkit-search-cancel-button]:hidden',
            isHeader
              ? 'h-11 md:h-10 rounded-xl bg-white/95 text-base md:text-sm shadow-[0_1px_2px_rgba(47,54,64,0.08)] ring-1 ring-black/5 focus:bg-white focus:ring-2 focus:ring-text-on-brand/25'
              : 'h-11 rounded-xl border border-input bg-background text-base focus:border-brand focus:ring-2 focus:ring-brand/30',
            rightPadding
          )}
        />
        <div className="absolute right-1 flex items-center">
          {showClear && (
            <button
              type="button"
              onClick={resetSearch}
              aria-label="Очистити пошук"
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
          {voiceSupported && (
            <button
              type="button"
              onClick={startVoice}
              aria-label="Голосовий пошук"
              aria-pressed={listening}
              className={cn(
                'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-muted',
                listening ? 'text-brand-dark' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Mic size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {open && query.length >= 1 && (
        <div className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border border-border/80 bg-card text-foreground shadow-[0_12px_32px_rgba(47,54,64,0.16)]">
          {hasResults ? (
            <div
              id={listboxId}
              role="listbox"
              className="max-h-[min(70dvh,30rem)] overflow-y-auto overscroll-contain py-1.5"
            >
              {suggestions.length > 0 && (
                <ul>
                  {suggestions.map((text, idx) => (
                    <li
                      key={text}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={idx === activeIndex}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          navigateTo(options[idx])
                        }}
                        onClick={() => navigateTo(options[idx])}
                        className={cn(
                          'flex min-h-10 w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-muted',
                          idx === activeIndex && 'bg-muted'
                        )}
                      >
                        <Search size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">
                          <HighlightMatch text={text} query={searchedQuery || query} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {categories.length > 0 && (
                <div className={cn(suggestions.length > 0 && 'mt-1 border-t border-border/70 pt-2')}>
                  <p className="px-4 pb-1 text-xs font-semibold text-foreground">
                    Шукати «{searchedQuery || query}» в категорії
                  </p>
                  <ul>
                    {categories.map((cat, idx) => {
                      const optIdx = categoryOffset + idx
                      return (
                        <li
                          key={cat.slug}
                          id={`${listboxId}-opt-${optIdx}`}
                          role="option"
                          aria-selected={optIdx === activeIndex}
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              navigateTo(options[optIdx])
                            }}
                            onClick={() => navigateTo(options[optIdx])}
                            className={cn(
                              'flex min-h-10 w-full items-center gap-3 px-4 py-2 text-left text-sm text-foreground transition-colors hover:bg-muted',
                              optIdx === activeIndex && 'bg-muted'
                            )}
                          >
                            <Search size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">{cat.label}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {items.length > 0 && (
                <div className="mt-1 border-t border-border/70 pt-2">
                  <p className="px-4 pb-1 text-xs font-semibold text-muted-foreground">Товари</p>
                  <ul>
                    {items.map((item, idx) => {
                      const optIdx = productOffset + idx
                      const hasSale =
                        typeof item.compareAtPrice === 'number' && item.compareAtPrice > item.price
                      return (
                        <li
                          key={item.id}
                          id={`${listboxId}-opt-${optIdx}`}
                          role="option"
                          aria-selected={optIdx === activeIndex}
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault()
                              navigateTo(options[optIdx])
                            }}
                            onClick={() => navigateTo(options[optIdx])}
                            className={cn(
                              'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-muted',
                              optIdx === activeIndex && 'bg-muted'
                            )}
                          >
                            {item.image ? (
                              <Image
                                src={item.image}
                                alt=""
                                width={40}
                                height={40}
                                className="size-10 shrink-0 rounded-lg border border-border/50 object-cover"
                              />
                            ) : (
                              <span
                                className="size-10 shrink-0 rounded-lg bg-muted"
                                aria-hidden="true"
                              />
                            )}
                            <span className="min-w-0 flex-1 truncate text-foreground">
                              {item.name}
                            </span>
                            <span className="shrink-0 text-right tabular-nums">
                              <span className="block text-sm font-bold text-foreground">
                                {formatPrice(item.price, item.currency ?? 'UAH')}
                              </span>
                              {hasSale && (
                                <span className="block text-xs text-muted-foreground line-through">
                                  {formatPrice(item.compareAtPrice!, item.currency ?? 'UAH')}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  setOpen(false)
                  router.push(`/search?q=${encodeURIComponent(searchedQuery || query)}`)
                }}
                onClick={() => {
                  setOpen(false)
                  router.push(`/search?q=${encodeURIComponent(searchedQuery || query)}`)
                }}
                className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-border/70 px-4 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-light/25"
              >
                Усі результати для «{searchedQuery || query}»
                {totalCount > 0 && <span className="tabular-nums">({totalCount})</span>}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="p-4 text-sm text-muted-foreground">
              {showEmpty ? (
                <>
                  <p>Нічого не знайдено за запитом «{query}».</p>
                  <button
                    type="button"
                    onClick={resetSearch}
                    className="mt-1 inline-flex min-h-10 items-center gap-1 font-medium text-brand-dark underline"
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
