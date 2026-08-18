'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export function PasswordInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false)

  return (
    <div className={cn('relative', className)}>
      <Input {...props} type={show ? 'text' : 'password'} className="pr-9" />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Сховати пароль' : 'Показати пароль'}
        className="absolute inset-y-0 right-1 flex w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}