import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://zooprofi.ua').replace(/\/+$/, '')
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin/',
        '/zooprofiadmin',
        '/api/',
        '/auth/',
        '/account/',
        '/cart',
        '/checkout',
        '/orders/',
        '/wishlist',
        '/messages',
        '/login',
        '/signup',
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
