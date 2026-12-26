'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, Menu, X } from 'lucide-react'
import { PET_CATEGORIES } from '@/lib/pet-categories'
import { PetIcon } from '@/components/pet-icon'

export const OPEN_CATEGORIES_EVENT = 'zooprofi:open-categories'

export function MobileCategoryMenu() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()

  function openMenu() {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    setIsOpen(true)
  }

  function closeMenu() {
    dialogRef.current?.close()
  }

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    function closeOnDesktop() {
      if (desktop.matches) dialogRef.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  useEffect(() => {
    dialogRef.current?.close()
  }, [pathname])

  useEffect(() => {
    function onOpenRequest() {
      const dialog = dialogRef.current
      if (!dialog || dialog.open) return
      dialog.showModal()
      setIsOpen(true)
    }
    window.addEventListener(OPEN_CATEGORIES_EVENT, onOpenRequest)
    return () => window.removeEventListener(OPEN_CATEGORIES_EVENT, onOpenRequest)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [isOpen])

  return (
    <>
      <button
        type="button"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg md:hidden"
        aria-label="Меню категорій"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls="mobile-category-menu"
        onClick={openMenu}
      >
        <Menu size={22} aria-hidden="true" />
      </button>
      <dialog
        ref={dialogRef}
        id="mobile-category-menu"
        aria-labelledby="mobile-category-menu-title"
        onClose={() => setIsOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu()
        }}
        className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(86vw,340px)] max-w-none border-0 bg-white text-gray-900 shadow-xl backdrop:bg-black/40 md:hidden"
      >
        <div className="flex min-h-full flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 id="mobile-category-menu-title" className="text-lg font-semibold">Каталог</h2>
            <button
              type="button"
              className="flex size-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100"
              aria-label="Закрити меню"
              onClick={closeMenu}
              autoFocus
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Товари за типом тварини" className="space-y-1 p-3">
            {PET_CATEGORIES.map((category) => {
              const href = `/categories/${category.slug}`
              const active = pathname === href
              return (
                <Link
                  key={category.slug}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  onClick={closeMenu}
                  className={`flex min-h-12 items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition-colors ${active ? 'bg-brand/15 text-gray-900' : 'text-gray-700 hover:bg-gray-100'}`}
                >
                  <PetIcon type={category.petType} className="size-6 shrink-0" />
                  <span className="flex-1">{category.label}</span>
                  <ChevronRight className="size-4 text-gray-400" aria-hidden="true" />
                </Link>
              )
            })}
          </nav>
        </div>
      </dialog>
    </>
  )
}
