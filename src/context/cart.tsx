'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ShoppingCart, Undo2 } from 'lucide-react'

export interface CartItem {
  productId: number
  slug: string
  name: string
  price: number
  compareAtPrice?: number | null
  sku?: string
  image: string | null
  qty: number
  maxQty: number
}

export interface AppliedPromo {
  code: string
  discountAmount: number
  discountType?: string
  discountValue?: number
  description?: string | null
  isPersonalized?: boolean
}

interface CartState {
  items: CartItem[]
}

type CartAction =
  | { type: 'ADD_ITEM'; payload: CartItem }
  | { type: 'RESTORE_ITEM'; payload: { item: CartItem; index: number } }
  | { type: 'REMOVE_ITEM'; payload: { productId: number } }
  | { type: 'UPDATE_QTY'; payload: { productId: number; qty: number } }
  | { type: 'SYNC_ITEMS'; payload: CartItem[] }
  | { type: 'CLEAR' }
  | { type: 'HYDRATE'; payload: CartItem[] }

const STORAGE_KEY = 'zooprofi-cart'
const PROMO_STORAGE_KEY = 'zooprofi-promo'

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'ADD_ITEM': {
      const safeMax = Math.max(0, Math.floor(action.payload.maxQty))
      if (safeMax <= 0) return state
      const clampedAddQty = Math.max(1, Math.min(Math.floor(action.payload.qty) || 1, safeMax))
      const existing = state.items.find((i) => i.productId === action.payload.productId)
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.productId === action.payload.productId
              ? {
                  ...i,
                  price: action.payload.price,
                  compareAtPrice: action.payload.compareAtPrice ?? i.compareAtPrice,
                  sku: action.payload.sku ?? i.sku,
                  image: action.payload.image ?? i.image,
                  maxQty: safeMax,
                  qty: Math.min(i.qty + clampedAddQty, safeMax),
                }
              : i
          ),
        }
      }
      return {
        items: [
          ...state.items,
          { ...action.payload, maxQty: safeMax, qty: clampedAddQty },
        ],
      }
    }
    case 'RESTORE_ITEM': {
      if (state.items.some((i) => i.productId === action.payload.item.productId)) {
        return state
      }
      const next = [...state.items]
      next.splice(Math.min(Math.max(0, action.payload.index), next.length), 0, action.payload.item)
      return { items: next }
    }
    case 'REMOVE_ITEM':
      return { items: state.items.filter((i) => i.productId !== action.payload.productId) }
    case 'UPDATE_QTY':
      return {
        items: state.items.map((i) => {
          if (i.productId !== action.payload.productId) return i
          if (i.maxQty <= 0) return i
          return { ...i, qty: Math.max(1, Math.min(Math.floor(action.payload.qty) || 1, i.maxQty)) }
        }),
      }
    case 'SYNC_ITEMS':
      return { items: action.payload }
    case 'CLEAR':
      return { items: [] }
    case 'HYDRATE':
      return { items: action.payload }
    default:
      return state
  }
}

interface CartToast {
  kind: 'added' | 'removed'
  message: string
  removed?: { item: CartItem; index: number }
}

const CartContext = createContext<{
  state: CartState
  hydrated: boolean
  addItem: (item: CartItem) => void
  removeItem: (productId: number) => void
  updateQty: (productId: number, qty: number) => void
  syncItems: (items: CartItem[]) => void
  clearCart: () => void
  resetLocalCart: () => void
  appliedPromo: AppliedPromo | null
  setAppliedPromo: (promo: AppliedPromo | null) => void
  clearPromo: () => void
  totalItems: number
  totalPrice: number
} | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [state, dispatch] = useReducer(cartReducer, { items: [] })
  const [hydrated, setHydrated] = useState(false)
  const [appliedPromo, setAppliedPromoState] = useState<AppliedPromo | null>(null)
  const [toast, setToast] = useState<CartToast | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isAuthRef = useRef(false)
  const syncReadyRef = useRef(false)
  const authSyncedRef = useRef(false)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const skipEmptySyncRef = useRef(false)

  // Hydrate cart and promo strictly ONCE before enabling localStorage persistence
  useEffect(() => {
    let initialItems: CartItem[] = []
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) initialItems = parsed as CartItem[]
      } catch {
        /* ignore malformed storage */
      }
    }

    let initialPromo: AppliedPromo | null = null
    const storedPromo = localStorage.getItem(PROMO_STORAGE_KEY)
    if (storedPromo) {
      try {
        const parsed = JSON.parse(storedPromo) as AppliedPromo
        if (parsed?.code) initialPromo = parsed
      } catch {
        /* ignore malformed storage */
      }
    }

    // Queue hydration inside a microtask so state updates stay clean under React 19 lint rules
    queueMicrotask(() => {
      dispatch({ type: 'HYDRATE', payload: initialItems })
      setAppliedPromoState(initialPromo)
      setHydrated(true)
    })

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    }
  }, [])

  // Server decides auth (guests get authenticated:false).
  // shortcut: sync check once after mount and on first navigation after login; no ClerkJS here by design.
  useEffect(() => {
    if (!hydrated || authSyncedRef.current) {
      return
    }
    let cancelled = false
    const localItems = state.items
    fetch('/api/sync/cart')
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { authenticated?: boolean; items?: CartItem[] } | null) => {
        if (cancelled || !data?.authenticated) return
        isAuthRef.current = true
        authSyncedRef.current = true
        if (localItems.length > 0) {
          const mergeRes = await fetch('/api/sync/cart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              items: localItems.map((i) => ({ productId: i.productId, qty: i.qty })),
              mode: 'merge',
            }),
          })
          if (!cancelled && mergeRes.ok) {
            const merged = (await mergeRes.json()) as { items?: CartItem[] }
            if (Array.isArray(merged.items)) {
              dispatch({ type: 'HYDRATE', payload: merged.items })
            }
          }
        } else if (Array.isArray(data.items) && data.items.length > 0) {
          dispatch({ type: 'HYDRATE', payload: data.items })
        }
        syncReadyRef.current = true
      })
      .catch(() => {
        /* ignore offline errors */
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, pathname])

  // Persist cart only AFTER hydration (prevents wiping saved cart with [])
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items))
    } catch {
      /* ignore quota/private-mode errors */
    }
    if (!isAuthRef.current || !syncReadyRef.current) return
    if (skipEmptySyncRef.current && state.items.length === 0) {
      skipEmptySyncRef.current = false
      return
    }
    skipEmptySyncRef.current = false
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    syncTimerRef.current = setTimeout(() => {
      fetch('/api/sync/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: state.items.map((i) => ({ productId: i.productId, qty: i.qty })),
          mode: 'replace',
        }),
      }).catch(() => {
        /* ignore offline sync errors */
      })
    }, 400)
  }, [state.items, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      if (appliedPromo) {
        localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(appliedPromo))
      } else {
        localStorage.removeItem(PROMO_STORAGE_KEY)
      }
    } catch {
      /* ignore */
    }
  }, [appliedPromo, hydrated])

  // Sync cart and promo across browser tabs
  useEffect(() => {
    function handleStorage(e: StorageEvent) {
      if (e.key === STORAGE_KEY) {
        try {
          const parsed = e.newValue ? JSON.parse(e.newValue) : []
          if (Array.isArray(parsed)) {
            dispatch({ type: 'HYDRATE', payload: parsed as CartItem[] })
          }
        } catch {
          /* ignore */
        }
      }
      if (e.key === PROMO_STORAGE_KEY) {
        try {
          const parsed = e.newValue ? (JSON.parse(e.newValue) as AppliedPromo) : null
          setAppliedPromoState(parsed?.code ? parsed : null)
        } catch {
          setAppliedPromoState(null)
        }
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  const showToast = useCallback((next: CartToast, durationMs = 2800) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast(next)
    toastTimer.current = setTimeout(() => setToast(null), durationMs)
  }, [])

  const addItem = useCallback(
    (item: CartItem) => {
      dispatch({ type: 'ADD_ITEM', payload: item })
      showToast({ kind: 'added', message: 'Товар додано в кошик' }, 2600)
    },
    [showToast]
  )

  const removeItem = useCallback(
    (productId: number) => {
      const idx = state.items.findIndex((i) => i.productId === productId)
      const removed = idx >= 0 ? state.items[idx] : undefined
      dispatch({ type: 'REMOVE_ITEM', payload: { productId } })
      if (removed) {
        showToast(
          {
            kind: 'removed',
            message: `«${removed.name}» видалено`,
            removed: { item: removed, index: idx },
          },
          4500
        )
      }
    },
    [state.items, showToast]
  )

  const handleUndo = useCallback(() => {
    if (!toast?.removed) return
    dispatch({ type: 'RESTORE_ITEM', payload: toast.removed })
    setToast(null)
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [toast])

  const updateQty = useCallback((productId: number, qty: number) => {
    dispatch({ type: 'UPDATE_QTY', payload: { productId, qty } })
  }, [])

  const syncItems = useCallback((items: CartItem[]) => {
    dispatch({ type: 'SYNC_ITEMS', payload: items })
  }, [])

  const setAppliedPromo = useCallback((promo: AppliedPromo | null) => {
    setAppliedPromoState(promo)
  }, [])

  const clearPromo = useCallback(() => {
    setAppliedPromoState(null)
  }, [])

  const clearCart = useCallback(() => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current)
      syncTimerRef.current = null
    }
    if (toastTimer.current) {
      clearTimeout(toastTimer.current)
      toastTimer.current = null
    }
    setToast(null)
    skipEmptySyncRef.current = true
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(PROMO_STORAGE_KEY)
    } catch {
      /* ignore quota/private-mode errors */
    }
    dispatch({ type: 'CLEAR' })
    setAppliedPromoState(null)
    if (isAuthRef.current && syncReadyRef.current) {
      // Flush empty cart immediately so redirects (e.g. WayForPay) do not kill the debounce timer.
      fetch('/api/sync/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [], mode: 'replace' }),
        keepalive: true,
      }).catch(() => {
        /* ignore offline sync errors */
      })
    }
  }, [])

  const resetLocalCart = useCallback(() => {
    // Disarm server sync first so logout never replaces the saved DB cart with [].
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current)
      syncTimerRef.current = null
    }
    if (toastTimer.current) {
      clearTimeout(toastTimer.current)
      toastTimer.current = null
    }
    isAuthRef.current = false
    syncReadyRef.current = false
    authSyncedRef.current = false
    setToast(null)
    dispatch({ type: 'CLEAR' })
    setAppliedPromoState(null)
    try {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(PROMO_STORAGE_KEY)
    } catch {
      /* ignore quota/private-mode errors */
    }
  }, [])

  const totalItems = state.items.reduce((s, i) => s + i.qty, 0)
  const totalPrice = state.items.reduce((s, i) => s + i.price * i.qty, 0)

  const value = useMemo(
    () => ({
      state,
      hydrated,
      addItem,
      removeItem,
      updateQty,
      syncItems,
      clearCart,
      resetLocalCart,
      appliedPromo,
      setAppliedPromo,
      clearPromo,
      totalItems,
      totalPrice,
    }),
    [
      state,
      hydrated,
      addItem,
      removeItem,
      updateQty,
      syncItems,
      clearCart,
      resetLocalCart,
      appliedPromo,
      setAppliedPromo,
      clearPromo,
      totalItems,
      totalPrice,
    ]
  )

  return (
    <CartContext.Provider
      value={value}
    >
      {children}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-5">
          <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-foreground px-4 py-3 text-sm text-background shadow-lg">
            <ShoppingCart className="size-4 shrink-0" />
            <span className="truncate font-medium">{toast.message}</span>
            {toast.kind === 'added' ? (
              <Link
                href="/cart"
                className="shrink-0 font-semibold text-brand underline underline-offset-2 hover:text-brand-light"
              >
                В кошик
              </Link>
            ) : (
              toast.removed && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand underline underline-offset-2 hover:text-brand-light"
                >
                  <Undo2 size={14} />
                  Відновити
                </button>
              )
            )}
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
