import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Zooprofi — товари для тварин',
    short_name: 'Zooprofi',
    description:
      'Корми, іграшки та аксесуари для котів, собак та інших улюбленців. Доставка по Україні.',
    lang: 'uk',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#F7A823',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
