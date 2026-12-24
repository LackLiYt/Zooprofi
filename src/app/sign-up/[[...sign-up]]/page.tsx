import { redirect } from 'next/navigation'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export default async function SignUpAliasPage({
  searchParams: legacySearchParams,
}: {
  searchParams: Promise<{ redirect?: string; redirect_url?: string }>
}) {
  const params = await legacySearchParams
  const target = sanitizeRedirectPath(params.redirect ?? params.redirect_url, '/')
  redirect(`/signup${target !== '/' ? `?redirect=${encodeURIComponent(target)}` : ''}`)
}
