import { Card, CardContent } from '@/components/ui/card'

export default function AccountViewedPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">Переглянуті товари</h1>
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Тут з’являться переглянуті Вами товари
        </CardContent>
      </Card>
    </div>
  )
}