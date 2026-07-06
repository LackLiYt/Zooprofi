import { getCurrentProfile } from '@/lib/queries/profile'
import { redirect } from 'next/navigation'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await getCurrentProfile()

  if (!profile || !['admin', 'manager'].includes(profile.role)) {
    redirect('/login')
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 border-r bg-muted p-4">
        <h2 className="mb-4 text-lg font-semibold">Zooprofi Admin</h2>
        <nav className="space-y-2">
          <a href="/admin" className="block text-sm hover:underline">
            Панель
          </a>
          <a href="/admin/products" className="block text-sm hover:underline">
            Товари
          </a>
          <a href="/admin/orders" className="block text-sm hover:underline">
            Замовлення
          </a>
          <a href="/admin/users" className="block text-sm hover:underline">
            Користувачі
          </a>
          <a href="/admin/sync" className="block text-sm hover:underline">
            Синхронізація
          </a>
        </nav>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}
