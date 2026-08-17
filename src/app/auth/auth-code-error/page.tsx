import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AuthCodeErrorPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <Card size="sm" className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle className="text-xl">Посилання недійсне</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Посилання застаріло або вже використане. Спробуйте увійти ще раз.
          </p>
          <Button render={<Link href="/login" />} nativeButton={false} className="w-full">
            Перейти до входу
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}