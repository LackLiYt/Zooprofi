import { getCurrentProfile } from '@/lib/queries/profile'
import { redirect } from 'next/navigation'
import { ClerkProvider } from '@clerk/nextjs'
import { AdminNav } from '@/components/admin/admin-nav'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await getCurrentProfile()

  if (!profile) {
    redirect('/login?redirect=/admin')
  }
  if (!['admin', 'manager'].includes(profile.role)) {
    redirect('/')
  }

  return (
    <ClerkProvider signInUrl="/login" signUpUrl="/signup">
      <div className="flex min-h-screen flex-col md:flex-row">
        <AdminNav />
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </ClerkProvider>
  )
}
