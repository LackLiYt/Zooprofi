import Link from 'next/link'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <p className="text-6xl font-extrabold text-brand">404</p>
      <h1 className="mt-4 text-2xl font-bold text-gray-900">Сторінку не знайдено</h1>
      <p className="mt-2 text-base text-muted-foreground">
        Можливо, товар уже розпродано або посилання застаріло.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button nativeButton={false} render={<Link href="/" />}>
          На головну
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/search" />}>
          До каталогу
        </Button>
      </div>
    </div>
  )
}
