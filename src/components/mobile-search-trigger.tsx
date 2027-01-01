'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Mic, Search, X } from 'lucide-react'
import {
  HighlightMatch,
  type SuggestedCategory,
  type SuggestionItem,
} from '@/components/search-bar'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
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

export function MobileSearchTrigger({ variant = 'icon' }: { variant?: 'icon' | 'input' }) {
  const router = useRouter()
  const pathname = usePathname()
  const [openedPath, setOpenedPath] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [categories, setCategories] = useState<SuggestedCategory[]>([])
  const [items, setItems] = useState<SuggestionItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [searchedQuery, setSearchedQuery] = useState('')
  const [listening, setListening] = useState(false)
  const voiceSupported = useSyncExternalStore(subscribeNoop, getVoiceSupported, () => false)
  const inputRef = useRef<HTMLInputElement>(null)
  const isOpen = openedPath === pathname
  const query = value.trim()

  function closeModal() {
    setOpenedPath(null)
    setValue('')
    setSuggestions([])
    setCategories([])
    setItems([])
    setTotalCount(0)
    setSearchedQuery('')
    setLoading(false)
  }

  function navigateTo(href: string) {
    closeModal()
    router.push(href)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!query) {
      inputRef.current?.focus()
      return
    }
    navigateTo(`/search?q=${encodeURIComponent(query)}`)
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
      }
      recognition.onerror = () => setListening(false)
      recognition.onend = () => setListening(false)
      setListening(true)
      recognition.start()
    } catch {
      setListening(false)
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const frame = requestAnimationFrame(() => inputRef.current?.focus())

    const desktop = window.matchMedia('(min-width: 768px)')
    function onResize() {
      if (desktop.matches) setOpenedPath(null)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenedPath(null)
    }
    desktop.addEventListener('change', onResize)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.body.style.overflow = previousOverflow
      desktop.removeEventListener('change', onResize)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || query.length < 1) return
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
  }, [isOpen, query])

  const hasResults = suggestions.length > 0 || categories.length > 0 || items.length > 0
  const showEmptyResults = query.length >= 1 && !loading && searchedQuery === query && !hasResults
  const activeQuery = searchedQuery || query

  return (
    <>
      {variant === 'input' ? (
        <button
          type="button"
          onClick={() => setOpenedPath(pathname)}
          className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-border/80 bg-white px-3.5 text-left text-sm text-muted-foreground shadow-[0_2px_6px_rgba(47,54,64,0.06)] transition-colors hover:border-brand/60 md:hidden"
        >
          <Search size={18} className="shrink-0" aria-hidden="true" />
          <span className="truncate">Я шукаю...</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpenedPath(pathname)}
          aria-label="Пошук"
          className="flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:text-text-on-brand/70 md:hidden"
        >
          <Search size={20} aria-hidden="true" />
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Пошук товарів"
          className="fixed inset-0 z-50 flex h-dvh flex-col bg-background text-foreground animate-in fade-in duration-150 motion-reduce:animate-none md:hidden"
        >
          <form
            onSubmit={handleSubmit}
            role="search"
            className="flex shrink-0 items-center gap-1 border-b border-border bg-card px-2 py-2"
          >
            <button
              type="button"
              onClick={closeModal}
              aria-label="Закрити пошук"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
            >
              <ArrowLeft size={22} aria-hidden="true" />
            </button>

            <input
              ref={inputRef}
              type="search"
              name="q"
              value={value}
              onChange={(e) => {
                const next = e.target.value
                setValue(next)
                if (next.trim().length < 1) {
                  setSuggestions([])
                  setCategories([])
                  setItems([])
                  setTotalCount(0)
                  setSearchedQuery('')
                  setLoading(false)
                }
              }}
              aria-label="Пошук товарів"
              placeholder="Я шукаю..."
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />

            {value.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setValue('')
                  setSuggestions([])
                  setCategories([])
                  setItems([])
                  setTotalCount(0)
                  setSearchedQuery('')
                  setLoading(false)
                  inputRef.current?.focus()
                }}
                aria-label="Очистити пошук"
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}

            {voiceSupported && (
              <button
                type="button"
                onClick={startVoice}
                aria-label="Голосовий пошук"
                aria-pressed={listening}
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-muted',
                  listening ? 'text-brand-dark' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Mic size={20} aria-hidden="true" />
              </button>
            )}
          </form>

          <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
            {query.length < 1 ? (
              <div className="flex flex-col items-center justify-center px-6 pt-16 text-center">
                <div className="mb-5 grid size-24 place-items-center rounded-full bg-brand-light/45 text-text-on-brand">
                  <Search size={42} strokeWidth={1.6} aria-hidden="true" />
                </div>
                <p className="text-lg font-bold tracking-tight text-foreground">
                  Ви ще нічого не шукали
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">Знайдіть потрібні товари</p>
              </div>
            ) : hasResults ? (
              <div className="py-2">
                {suggestions.length > 0 && (
                  <ul>
                    {suggestions.map((text) => (
                      <li key={text}>
                        <button
                          type="button"
                          onClick={() => navigateTo(`/search?q=${encodeURIComponent(text)}`)}
                          className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-base transition-colors hover:bg-muted"
                        >
                          <Search
                            size={17}
                            className="shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 truncate">
                            <HighlightMatch text={text} query={activeQuery} />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {categories.length > 0 && (
                  <div
                    className={cn(suggestions.length > 0 && 'mt-2 border-t border-border/70 pt-3')}
                  >
                    <p className="px-4 pb-1 text-xs font-semibold text-foreground">
                      Шукати «{activeQuery}» в категорії
                    </p>
                    <ul>
                      {categories.map((cat) => (
                        <li key={cat.slug}>
                          <button
                            type="button"
                            onClick={() =>
                              navigateTo(
                                `/search?q=${encodeURIComponent(activeQuery)}&category=${encodeURIComponent(cat.slug)}`
                              )
                            }
                            className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-base transition-colors hover:bg-muted"
                          >
                            <Search
                              size={17}
                              className="shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{cat.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {items.length > 0 && (
                  <div className="mt-2 border-t border-border/70 pt-3">
                    <p className="px-4 pb-1 text-xs font-semibold text-muted-foreground">Товари</p>
                    <ul>
                      {items.map((item) => {
                        const hasSale =
                          typeof item.compareAtPrice === 'number' &&
                          item.compareAtPrice > item.price
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => navigateTo(`/products/${item.slug}`)}
                              className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted"
                            >
                              {item.image ? (
                                <Image
                                  src={item.image}
                                  alt=""
                                  width={44}
                                  height={44}
                                  className="size-11 shrink-0 rounded-lg border border-border/50 object-cover"
                                />
                              ) : (
                                <span
                                  className="size-11 shrink-0 rounded-lg bg-muted"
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
                  onClick={() => navigateTo(`/search?q=${encodeURIComponent(activeQuery)}`)}
                  className="mt-2 flex min-h-12 w-full items-center justify-center gap-1.5 border-t border-border/70 px-4 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-light/25"
                >
                  Усі результати для «{activeQuery}»
                  {totalCount > 0 && <span className="tabular-nums">({totalCount})</span>}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : showEmptyResults ? (
              <div className="px-6 py-12 text-center">
                <p className="text-base font-medium text-foreground">
                  Нічого не знайдено за запитом «{query}»
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Спробуйте іншу назву, бренд або артикул
                </p>
              </div>
            ) : (
              <p className="px-4 py-6 text-sm text-muted-foreground">Шукаємо…</p>
            )}
          </div>
        </div>
      )}
    </>
  )
}
