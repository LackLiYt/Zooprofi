'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('App error boundary caught:', error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <h1 className="text-2xl font-bold text-gray-900">Щось пішло не так</h1>
      <p className="mt-2 text-base text-muted-foreground">
        Сталася неочікувана помилка під час завантаження сторінки. Спробуйте оновити її.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Спробувати ще раз</Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
          На головну
        </Button>
      </div>
    </div>
  )
}
