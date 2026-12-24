/**
 * Validates an internal redirect path to prevent open redirects and javascript:/data: XSS.
 * Only relative same-origin paths starting with a single `/` are permitted.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = '/'
): string {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback
  }

  try {
    const parsed = new URL(trimmed, 'http://localhost.invalid')
    if (parsed.origin !== 'http://localhost.invalid') {
      return fallback
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}
