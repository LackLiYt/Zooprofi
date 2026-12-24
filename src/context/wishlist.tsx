'use client'

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type ReactNode,
} from 'react'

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
  count: number
} | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wishlistReducer, { ids: [], hydrated: false })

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
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!state.hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ids))
    } catch {
      // Ignore quota / private browsing errors
    }
  }, [state.ids, state.hydrated])

  const isFavorite = (id: number) => state.ids.includes(id)
  const toggle = (id: number) => {
    if (!Number.isInteger(id) || id <= 0) return
    dispatch({ type: 'TOGGLE', payload: id })
  }
  const count = state.ids.length

  return (
    <WishlistContext.Provider
      value={{ ids: state.ids, hydrated: state.hydrated, isFavorite, toggle, count }}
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
