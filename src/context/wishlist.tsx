'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type ReactNode,
} from 'react'
import { usePathname } from 'next/navigation'

interface WishlistState {
  ids: number[]
  hydrated: boolean
}

type WishlistAction =
  | { type: 'TOGGLE'; payload: number }
  | { type: 'HYDRATE'; payload: number[] }
  | { type: 'CLEAR' }

const STORAGE_KEY = 'zooprofi-wishlist'

function parseWishlistIds(raw: string | null): number[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const valid = parsed
      .map((x) => Number(x))
      .filter((n) => Number.isInteger(n) && n > 0)
    return Array.from(new Set(valid))
  } catch {
    return []
  }
}

function wishlistReducer(state: WishlistState, action: WishlistAction): WishlistState {
  switch (action.type) {
    case 'TOGGLE': {
      const has = state.ids.includes(action.payload)
      return {
        ...state,
        ids: has
          ? state.ids.filter((id) => id !== action.payload)
          : [...state.ids, action.payload],
      }
    }
    case 'HYDRATE':
      return { ids: action.payload, hydrated: true }
    case 'CLEAR':
      return { ...state, ids: [] }
    default:
      return state
  }
}

const WishlistContext = createContext<{
  ids: number[]
  hydrated: boolean
  isFavorite: (id: number) => boolean
  toggle: (id: number) => void
  clearLocal: () => void
  count: number
} | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [state, dispatch] = useReducer(wishlistReducer, { ids: [], hydrated: false })
  const isAuthRef = useRef(false)
  const syncReadyRef = useRef(false)
  const authSyncedRef = useRef(false)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let ids: number[] = []
    try {
      ids = parseWishlistIds(window.localStorage.getItem(STORAGE_KEY))
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
    dispatch({ type: 'HYDRATE', payload: ids })

    function onStorage(e: StorageEvent) {
      if (e.key !== STORAGE_KEY) return
      dispatch({ type: 'HYDRATE', payload: parseWishlistIds(e.newValue) })
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    }
  }, [])

  // Server decides auth (guests get authenticated:false).
  // shortcut: sync check once after mount and on first navigation after login; no ClerkJS here by design.
  useEffect(() => {
    if (!state.hydrated || authSyncedRef.current) {
      return
    }
    let cancelled = false
    const localIds = state.ids
    fetch('/api/sync/wishlist')
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { authenticated?: boolean; ids?: number[] } | null) => {
        if (cancelled || !data?.authenticated) return
        isAuthRef.current = true
        authSyncedRef.current = true
        const merged = Array.from(new Set([...localIds, ...(data.ids ?? [])]))
        if (localIds.length > 0) {
          const mergeRes = await fetch('/api/sync/wishlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: merged, mode: 'merge' }),
          })
          if (!cancelled && mergeRes.ok) {
            const mergedData = (await mergeRes.json()) as { ids?: number[] }
            dispatch({ type: 'HYDRATE', payload: parseWishlistIds(JSON.stringify(mergedData.ids ?? [])) })
          }
        } else if (Array.isArray(data.ids) && data.ids.length > 0) {
          dispatch({ type: 'HYDRATE', payload: parseWishlistIds(JSON.stringify(data.ids)) })
        }
        syncReadyRef.current = true
      })
      .catch(() => {
        // Offline / guest — localStorage remains source of truth
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.hydrated, pathname])

  useEffect(() => {
    if (!state.hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ids))
    } catch {
      // Ignore quota / private browsing errors
    }
    if (!isAuthRef.current || !syncReadyRef.current) return
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    syncTimerRef.current = setTimeout(() => {
      fetch('/api/sync/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: state.ids, mode: 'replace' }),
      }).catch(() => {
        /* ignore offline sync errors */
      })
    }, 350)
  }, [state.ids, state.hydrated])

  const isFavorite = (id: number) => state.ids.includes(id)
  const toggle = (id: number) => {
    if (!Number.isInteger(id) || id <= 0) return
    dispatch({ type: 'TOGGLE', payload: id })
  }
  const clearLocal = useCallback(() => {
    // Disarm server sync first so logout never replaces the saved DB wishlist with [].
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current)
      syncTimerRef.current = null
    }
    isAuthRef.current = false
    syncReadyRef.current = false
    authSyncedRef.current = false
    dispatch({ type: 'CLEAR' })
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
  }, [])
  const count = state.ids.length

  return (
    <WishlistContext.Provider
      value={{ ids: state.ids, hydrated: state.hydrated, isFavorite, toggle, clearLocal, count }}
    >
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}
