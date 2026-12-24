import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { sanitizeRedirectPath } from '@/lib/security/redirect'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = sanitizeRedirectPath(searchParams.get('next'), '/')

  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  const baseOrigin =
    process.env.NODE_ENV === 'production' && forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : origin

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${baseOrigin}${next}`)
    }
    console.error('auth/callback: exchangeCodeForSession failed:', error)
  }

  return NextResponse.redirect(`${baseOrigin}/auth/auth-code-error`)
}
