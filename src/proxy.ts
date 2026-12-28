import { clerkMiddleware } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

const PROTECTED_PREFIXES = ['/admin', '/account']

export const proxy = clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl
  if (!PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return
  }

  const { userId } = await auth()
  if (!userId) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', `${pathname}${search}`)
    return NextResponse.redirect(loginUrl)
  }
})

export const config = {
  matcher: [
    // Skip static assets, metadata endpoints, webhooks, and cron jobs that use their own signature/secret auth.
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/health|api/payments/wayforpay/webhook|api/telegram/webhook|api/sync/webhook|api/cron/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|css|js|xml|json)$).*)',
  ],
}
