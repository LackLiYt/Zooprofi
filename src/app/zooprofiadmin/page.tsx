import { redirect } from 'next/navigation'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>
}) {
  const { redirect: next } = await searchParams
  const target = sanitizeRedirectPath(next, '/admin')
  // Staff role is enforced by the /admin layout (requireStaff); Clerk handles sign-in itself.
  redirect(`/login?redirect=${encodeURIComponent(target)}`)
}
