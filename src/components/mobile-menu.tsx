'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Menu, Phone, X } from 'lucide-react'
import { categories } from '@/lib/categories'

export function MobileMenu() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="p-2 -m-2"
        aria-label="Меню"
        aria-expanded={open}
      >
        <Menu size={22} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Каталог">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-card p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-lg font-bold text-foreground">Каталог</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 -m-2 text-foreground"
                aria-label="Закрити меню"
              >
                <X size={22} />
              </button>
            </div>
            <nav className="flex flex-col">
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/categories/${cat.slug}`}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium text-foreground hover:bg-muted transition-colors"
                >
                  <span className="text-xl" aria-hidden>
                    {cat.icon}
                  </span>
                  {cat.name}
                </Link>
              ))}
            </nav>
            <div className="mt-4 border-t border-border pt-4">
              <a
                href="tel:+380507202232"
                className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2.5 text-base font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Phone size={16} className="text-brand" />
                +38 (050) 720 22 32
              </a>
              <p className="px-3 text-sm text-muted-foreground">Щодня 9:00–20:00</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
