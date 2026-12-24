import { redirect } from 'next/navigation'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export default async function SignInAliasPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; redirect_url?: string }>
}) {
  const params = await searchParams
  const target = sanitizeRedirectPath(params.redirect ?? params.redirect_url, '/')
  redirect(`/login${target !== '/' ? `?redirect=${encodeURIComponent(target)}` : ''}`)
}
