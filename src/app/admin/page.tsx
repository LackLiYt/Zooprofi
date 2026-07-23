import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AdminDashboard() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Панель адміністратора</h1>
      <p className="text-muted-foreground">Ласкаво просимо до адмін-панелі Zooprofi.</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { title: 'Товари', value: '—' },
          { title: 'Замовлення', value: '—' },
          { title: 'Користувачі', value: '—' },
          { title: 'Дохід', value: '—' },
        ].map(({ title, value }) => (
          <Card key={title} size="sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
