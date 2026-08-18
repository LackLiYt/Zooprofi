'use client'

import { useEffect, useRef, useState } from 'react'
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
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  inputMode,
  maxSuggestions = 15,
  id,
}: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  const rootRef = useRef<HTMLDivElement>(null)

  if (value !== prevValue) {
    setPrevValue(value)
    setQuery(value)
  }

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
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
  }

  return (
    <div ref={rootRef} className="relative">
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        value={query}
        required
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        className="w-full rounded-lg border border-input bg-background px-3 py-2 pr-9 text-base outline-none focus:ring-2 focus:ring-brand/30"
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setOpen((o) => !o)}
        aria-label="Показати список"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
      >
        <ChevronsUpDown className="size-4" />
      </button>
      {open && filtered.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border bg-card py-1 shadow-lg">
          {filtered.map((opt) => (
            <li key={opt}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  selectOption(opt)
                }}
                className={cn(
                  'block w-full px-3 py-1.5 text-left text-sm hover:bg-muted',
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