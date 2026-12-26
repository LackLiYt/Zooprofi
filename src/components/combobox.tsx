'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ComboboxProps {
  value: string
  onChange: (value: string) => void
  options: string[]
  placeholder?: string
  inputMode?: 'text' | 'numeric'
  maxSuggestions?: number
  id?: string
  autoComplete?: string
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  inputMode,
  maxSuggestions = 15,
  id,
  autoComplete = 'off',
}: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()

  if (value !== prevValue) {
    setPrevValue(value)
    setQuery(value)
  }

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

  const filtered = options
    .filter((o) => o.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, maxSuggestions)

  function selectOption(opt: string) {
    onChange(opt)
    setQuery(opt)
    setOpen(false)
    setActiveIndex(-1)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        setActiveIndex(filtered.length > 0 ? 0 : -1)
      } else if (filtered.length > 0) {
        setActiveIndex((i) => (i + 1) % filtered.length)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (open && filtered.length > 0) {
        setActiveIndex((i) => (i <= 0 ? filtered.length - 1 : i - 1))
      }
      return
    }
    if (e.key === 'Enter' && open && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault()
      selectOption(filtered[activeIndex])
    }
  }

  function handleBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  return (
    <div ref={rootRef} className="relative" onBlur={handleBlur}>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open && filtered.length > 0}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
        }
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={query}
        required
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          onChange(e.target.value)
          setOpen(true)
          setActiveIndex(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 pr-11 text-base outline-none focus:ring-2 focus:ring-brand/30"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setOpen((o) => !o)}
        aria-label="Показати список"
        className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted-foreground"
      >
        <ChevronsUpDown className="size-4" />
      </button>
      {open && filtered.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-[min(50dvh,20rem)] w-full overflow-auto overscroll-contain rounded-lg border bg-card py-1 shadow-lg"
        >
          {filtered.map((opt, idx) => (
            <li
              key={opt}
              id={`${listboxId}-opt-${idx}`}
              role="option"
              aria-selected={opt === value}
            >
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  selectOption(opt)
                }}
                onClick={() => selectOption(opt)}
                className={cn(
                  'flex min-h-11 w-full items-center px-3 py-2 text-left text-base hover:bg-muted',
                  idx === activeIndex && 'bg-muted',
                  opt === value && 'bg-brand/5 font-medium text-brand'
                )}
              >
                {opt}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
