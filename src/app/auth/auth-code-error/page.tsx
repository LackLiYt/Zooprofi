import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AuthCodeErrorPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-light/30 via-white to-brand-light/20 px-4 py-12">
      <Card size="sm" className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Посилання недійсне</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            Посилання недійсне або вже використане. Запросіть нове — воно діє одну годину та
            має бути відкрите в тому ж браузері, де ви натиснули «Забули пароль».
          </p>
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: 'default' }), 'w-full')}
          >
            Повернутися до входу
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}