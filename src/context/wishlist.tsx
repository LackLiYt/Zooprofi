'use client'

import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react'

interface WishlistState {
  ids: number[]
}

type WishlistAction =
  | { type: 'TOGGLE'; payload: number }
  | { type: 'HYDRATE'; payload: number[] }
  | { type: 'CLEAR' }

const STORAGE_KEY = 'zooprofi-wishlist'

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
  isFavorite: (id: number) => boolean
  toggle: (id: number) => void
  count: number
} | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(wishlistReducer, { ids: [] })

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          dispatch({ type: 'HYDRATE', payload: parsed.map(Number) })
        }
      } catch {
        /* ignore */
      }
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ids))
  }, [state.ids])

  const isFavorite = (id: number) => state.ids.includes(id)
  const toggle = (id: number) => dispatch({ type: 'TOGGLE', payload: id })
  const count = state.ids.length

  return (
    <WishlistContext.Provider value={{ ids: state.ids, isFavorite, toggle, count }}>
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}