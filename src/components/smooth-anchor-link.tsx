'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { MouseEvent, ReactNode } from 'react'

interface SmoothAnchorLinkProps {
  sectionId: string
  className?: string
  children: ReactNode
}

export function SmoothAnchorLink({
  sectionId,
  className,
  children,
}: SmoothAnchorLinkProps) {
  const pathname = usePathname()

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (pathname !== '/') return
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return

    const target = document.getElementById(sectionId)
    if (!target) return

    e.preventDefault()
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start',
    })
    window.history.replaceState(null, '', `/#${sectionId}`)
  }

  return (
    <Link href={`/#${sectionId}`} onClick={handleClick} className={className}>
      {children}
    </Link>
  )
}
