'use client'

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
  type ReactNode,
} from 'react'

interface WishlistState {
  ids: number[]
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
        ids: has
          ? state.ids.filter((id) => id !== action.payload)
          : [...state.ids, action.payload],
      }
    }
    case 'HYDRATE':
      return { ids: action.payload }
    case 'CLEAR':
      return { ids: [] }
    default:
      return state
  }
}

const WishlistContext = createContext<{
  ids: number[]
  hydrated: boolean
  isFavorite: (id: number) => boolean
  toggle: (id: number) => void
  count: number
} | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wishlistReducer, { ids: [] })
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const ids = parseWishlistIds(window.localStorage.getItem(STORAGE_KEY))
      if (ids.length > 0) {
        dispatch({ type: 'HYDRATE', payload: ids })
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
    setHydrated(true)

    function onStorage(e: StorageEvent) {
      if (e.key !== STORAGE_KEY) return
      dispatch({ type: 'HYDRATE', payload: parseWishlistIds(e.newValue) })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ids))
    } catch {
      // Ignore quota / private browsing errors
    }
  }, [state.ids, hydrated])

  const isFavorite = (id: number) => state.ids.includes(id)
  const toggle = (id: number) => {
    if (!Number.isInteger(id) || id <= 0) return
    dispatch({ type: 'TOGGLE', payload: id })
  }
  const count = state.ids.length

  return (
    <WishlistContext.Provider
      value={{ ids: state.ids, hydrated, isFavorite, toggle, count }}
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
