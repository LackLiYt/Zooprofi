export const VIEWED_COOKIE = 'zooprofi-viewed'
export const VIEWED_MAX = 20
export const VIEWED_MAX_AGE_SECONDS = 60 * 60 * 24 * 30

export function parseViewedIds(value: string | undefined | null): number[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(decodeURIComponent(value))
    if (!Array.isArray(parsed)) return []
    const ids: number[] = []
    for (const id of parsed) {
      if (
        typeof id === 'number' &&
        Number.isInteger(id) &&
        id > 0 &&
        !ids.includes(id)
      ) {
        ids.push(id)
        if (ids.length >= VIEWED_MAX) break
      }
    }
    return ids
  } catch {
    return []
  }
}

export function pushViewedId(
  currentValue: string | null,
  productId: number
): string {
  const ids = parseViewedIds(currentValue)
  const next = [productId, ...ids.filter((id) => id !== productId)].slice(
    0,
    VIEWED_MAX
  )
  return JSON.stringify(next)
}