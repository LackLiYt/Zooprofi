import { NextResponse } from 'next/server'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

// Legacy Supabase OAuth/password callback; Clerk handles its own callbacks now.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  const baseOrigin =
    process.env.NODE_ENV === 'production' && forwardedHost ? `${forwardedProto}://${forwardedHost}` : origin

  if (searchParams.get('error')) {
    return NextResponse.redirect(`${baseOrigin}/auth/auth-code-error`)
  }
  return NextResponse.redirect(`${baseOrigin}${sanitizeRedirectPath(searchParams.get('next'), '/')}`)
}
