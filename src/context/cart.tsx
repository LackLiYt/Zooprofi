'use client'

import { createContext, useContext, useReducer, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'

interface CartItem {
  productId: number
  slug: string
  name: string
  price: number
  image: string | null
  qty: number
  maxQty: number
}

interface CartState {
  items: CartItem[]
}

type CartAction =
  | { type: 'ADD_ITEM'; payload: CartItem }
  | { type: 'REMOVE_ITEM'; payload: { productId: number } }
  | { type: 'UPDATE_QTY'; payload: { productId: number; qty: number } }
  | { type: 'CLEAR' }
  | { type: 'HYDRATE'; payload: CartItem[] }

const STORAGE_KEY = 'zooprofi-cart'

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'ADD_ITEM': {
      const existing = state.items.find((i) => i.productId === action.payload.productId)
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.productId === action.payload.productId
              ? { ...i, qty: Math.min(i.qty + action.payload.qty, i.maxQty) }
              : i
          ),
        }
      }
      return { items: [...state.items, action.payload] }
    }
    case 'REMOVE_ITEM':
      return { items: state.items.filter((i) => i.productId !== action.payload.productId) }
    case 'UPDATE_QTY':
      return {
        items: state.items.map((i) =>
          i.productId === action.payload.productId
            ? { ...i, qty: Math.max(1, Math.min(action.payload.qty, i.maxQty)) }
            : i
        ),
      }
    case 'CLEAR':
      return { items: [] }
    case 'HYDRATE':
      return { items: action.payload }
    default:
      return state
  }
}

const CartContext = createContext<{
  state: CartState
  addItem: (item: CartItem) => void
  removeItem: (productId: number) => void
  updateQty: (productId: number, qty: number) => void
  clearCart: () => void
  totalItems: number
  totalPrice: number
} | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, { items: [] })
  const [toastVisible, setToastVisible] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        dispatch({ type: 'HYDRATE', payload: JSON.parse(stored) })
      } catch { /* ignore */ }
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items))
  }, [state.items])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  function showToast() {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToastVisible(true)
    toastTimer.current = setTimeout(() => setToastVisible(false), 2600)
  }

  const addItem = (item: CartItem) => {
    dispatch({ type: 'ADD_ITEM', payload: item })
    showToast()
  }
  const removeItem = (productId: number) => dispatch({ type: 'REMOVE_ITEM', payload: { productId } })
  const updateQty = (productId: number, qty: number) => dispatch({ type: 'UPDATE_QTY', payload: { productId, qty } })
  const clearCart = () => dispatch({ type: 'CLEAR' })
  const totalItems = state.items.reduce((s, i) => s + i.qty, 0)
  const totalPrice = state.items.reduce((s, i) => s + i.price * i.qty, 0)

  return (
    <CartContext.Provider value={{ state, addItem, removeItem, updateQty, clearCart, totalItems, totalPrice }}>
      {children}
      {toastVisible && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg">
            <ShoppingCart className="size-4 shrink-0" />
            <span className="font-medium">Товар додано в кошик</span>
            <Link
              href="/cart"
              className="shrink-0 font-semibold text-brand underline underline-offset-2 hover:text-brand-dark"
            >
              Перейти в кошик
            </Link>
          </div>
        </div>
      )}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
