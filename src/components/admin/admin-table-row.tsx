'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

export function AdminTableRow({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  const router = useRouter()

  return (
    <tr
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, a, input, select, form, label')) return
        router.push(href)
      }}
      className={cn('cursor-pointer transition-colors hover:bg-muted/60', className)}
    >
      {children}
    </tr>
  )
}