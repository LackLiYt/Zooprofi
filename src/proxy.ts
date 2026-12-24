import { updateSession } from '@/lib/supabase/proxy'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

function redirectWithCookies(url: URL, source: NextResponse): NextResponse {
  const response = NextResponse.redirect(url)
  for (const cookie of source.cookies.getAll()) {
    response.cookies.set(cookie)
  }
  return response
}

export async function proxy(request: NextRequest) {
  const { supabaseResponse, claims, supabase } = await updateSession(request)

  const userId = claims?.sub

  const isAdminRoute = request.nextUrl.pathname.startsWith('/admin')

  if (isAdminRoute) {
    if (!userId) {
      const loginUrl = new URL('/login', request.url)
      const returnTarget = `${request.nextUrl.pathname}${request.nextUrl.search}`
      loginUrl.searchParams.set('redirect', returnTarget)
      return redirectWithCookies(loginUrl, supabaseResponse)
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single()

    if (!profile || !['admin', 'manager'].includes(profile.role)) {
      return redirectWithCookies(new URL('/', request.url), supabaseResponse)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
