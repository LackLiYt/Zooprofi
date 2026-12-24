export interface ImportReturnTarget {
  href: string
  label: string
  shortLabel: string
  ctaLabel: string
}

const ALLOWED_TARGETS: Record<string, ImportReturnTarget> = {
  '/admin/products': {
    href: '/admin/products',
    label: 'Назад до товарів',
    shortLabel: 'Товари',
    ctaLabel: 'Перейти до товарів',
  },
  '/admin/brands': {
    href: '/admin/brands',
    label: 'Назад до брендів',
    shortLabel: 'Бренди',
    ctaLabel: 'Перейти до брендів',
  },
  '/admin/sync': {
    href: '/admin/sync',
    label: 'Назад до синхронізації',
    shortLabel: 'Синхронізація',
    ctaLabel: 'Перейти до синхронізації',
  },
  '/admin/promotions': {
    href: '/admin/promotions',
    label: 'Назад до акцій',
    shortLabel: 'Акції',
    ctaLabel: 'Перейти до акцій',
  },
  '/admin': {
    href: '/admin',
    label: 'Назад до панелі',
    shortLabel: 'Панель',
    ctaLabel: 'Перейти до панелі',
  },
}

export function sanitizeImportFrom(from: string | null | undefined): string | null {
  if (!from) return null
  const normalized = from.trim().replace(/\/+$/, '') || '/'
  return normalized in ALLOWED_TARGETS ? normalized : null
}

export function resolveImportReturnTarget(params: {
  from?: string | null
  mode?: string | null
  batchKind?: 'price_list' | 'promotions' | 'text_paste' | null
}): ImportReturnTarget {
  const safeFrom = sanitizeImportFrom(params.from)
  if (safeFrom) return ALLOWED_TARGETS[safeFrom]

  if (params.mode === 'price_list' || params.batchKind === 'price_list') {
    return ALLOWED_TARGETS['/admin/products']
  }

  return ALLOWED_TARGETS['/admin/promotions']
}

export function buildImportHref(params: {
  batch?: string | null
  mode?: string | null
  from?: string | null
}): string {
  const qs = new URLSearchParams()
  if (params.batch) qs.set('batch', params.batch)
  if (params.mode && params.mode !== 'auto') qs.set('mode', params.mode)
  const safeFrom = sanitizeImportFrom(params.from)
  if (safeFrom) qs.set('from', safeFrom)
  const query = qs.toString()
  return query ? `/admin/promotions/import?${query}` : '/admin/promotions/import'
}
