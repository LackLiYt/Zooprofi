export const metadata = {
  title: 'Повідомлення',
  description: 'Ваші повідомлення від Zooprofi.',
}

export default function MessagesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold text-foreground">Повідомлення</h1>
      <div className="rounded-lg border p-10 text-center text-base text-muted-foreground">
        Повідомлень ще немає
      </div>
    </div>
  )
}