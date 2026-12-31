'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ProductGalleryProps {
  images: string[]
  name: string
}

interface Point {
  x: number
  y: number
}

interface GestureState {
  mode: 'pan' | 'pinch'
  startX: number
  startY: number
  startTx: number
  startTy: number
  startScale: number
  startDist: number
  startPx: number
  startPy: number
}

const MAX_ZOOM = 4

export function ProductGallery({ images, name }: ProductGalleryProps) {
  const validImages = images.filter((src) => typeof src === 'string' && src.trim().length > 0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [isZoomOpen, setIsZoomOpen] = useState(false)
  const [zoomIndex, setZoomIndex] = useState(0)

  const scrollerRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const zoomLayerRef = useRef<HTMLDivElement>(null)
  const pointersRef = useRef<Map<number, Point>>(new Map())
  const gestureRef = useRef<GestureState | null>(null)
  const transformRef = useRef({ scale: 1, x: 0, y: 0 })
  const movedRef = useRef(false)

  const safeIndex = Math.min(activeIndex, Math.max(0, validImages.length - 1))
  const current = validImages[safeIndex] ?? null

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  useEffect(() => {
    if (!isZoomOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [isZoomOpen])

  function handleScroll() {
    if (rafRef.current !== null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const el = scrollerRef.current
      if (!el || el.clientWidth === 0) return
      const idx = Math.round(el.scrollLeft / el.clientWidth)
      setActiveIndex(Math.max(0, Math.min(idx, validImages.length - 1)))
    })
  }

  function selectImage(idx: number) {
    setActiveIndex(idx)
    const el = scrollerRef.current
    if (el && el.clientWidth > 0) {
      el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' })
    }
  }

  function applyTransform() {
    const el = zoomLayerRef.current
    if (!el) return
    const t = transformRef.current
    el.style.transform = `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.scale})`
  }

  function clampTransform(t: { scale: number; x: number; y: number }) {
    const scale = Math.min(MAX_ZOOM, Math.max(1, t.scale))
    if (scale <= 1) return { scale: 1, x: 0, y: 0 }
    const rect = viewportRef.current?.getBoundingClientRect()
    const maxX = rect ? (rect.width * (scale - 1)) / 2 : 0
    const maxY = rect ? (rect.height * (scale - 1)) / 2 : 0
    return {
      scale,
      x: Math.max(-maxX, Math.min(maxX, t.x)),
      y: Math.max(-maxY, Math.min(maxY, t.y)),
    }
  }

  function resetZoom() {
    transformRef.current = { scale: 1, x: 0, y: 0 }
    applyTransform()
  }

  function openZoom(idx: number) {
    const dialog = dialogRef.current
    if (!dialog || validImages.length === 0) return
    setZoomIndex(idx)
    setActiveIndex(idx)
    pointersRef.current.clear()
    gestureRef.current = null
    movedRef.current = false
    transformRef.current = { scale: 1, x: 0, y: 0 }
    if (!dialog.open) dialog.showModal()
    setIsZoomOpen(true)
    applyTransform()
  }

  function closeZoom() {
    dialogRef.current?.close()
  }

  function handleDialogClose() {
    setIsZoomOpen(false)
    pointersRef.current.clear()
    gestureRef.current = null
    movedRef.current = false
    resetZoom()
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = e.currentTarget
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* pointer capture is best-effort */
    }
    if (pointersRef.current.size === 0) movedRef.current = false
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const t = transformRef.current

    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values())
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      gestureRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        startTx: t.x,
        startTy: t.y,
        startScale: t.scale,
        startDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        // Image-space point under the initial pinch midpoint
        startPx: (mx - cx - t.x) / t.scale,
        startPy: (my - cy - t.y) / t.scale,
      }
      movedRef.current = true
    } else if (pointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        startTx: t.x,
        startTy: t.y,
        startScale: t.scale,
        startDist: 0,
        startPx: 0,
        startPy: 0,
      }
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gestureRef.current
    if (!g) return
    const rect = e.currentTarget.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2

    if (g.mode === 'pinch' && pointersRef.current.size >= 2) {
      const [a, b] = Array.from(pointersRef.current.values())
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const scale = Math.min(MAX_ZOOM, Math.max(1, g.startScale * (dist / g.startDist)))
      transformRef.current = clampTransform({
        scale,
        x: mx - cx - g.startPx * scale,
        y: my - cy - g.startPy * scale,
      })
      applyTransform()
      return
    }

    if (g.mode === 'pan' && pointersRef.current.size === 1) {
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedRef.current = true
      if (transformRef.current.scale > 1) {
        transformRef.current = clampTransform({
          scale: transformRef.current.scale,
          x: g.startTx + dx,
          y: g.startTy + dy,
        })
        applyTransform()
      }
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.delete(e.pointerId)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    if (pointersRef.current.size === 0) {
      gestureRef.current = null
      if (transformRef.current.scale <= 1.01) resetZoom()
    } else if (pointersRef.current.size === 1) {
      const [p] = Array.from(pointersRef.current.values())
      const t = transformRef.current
      gestureRef.current = {
        mode: 'pan',
        startX: p.x,
        startY: p.y,
        startTx: t.x,
        startTy: t.y,
        startScale: t.scale,
        startDist: 0,
        startPx: 0,
        startPy: 0,
      }
    }
  }

  if (validImages.length === 0) {
    return (
      <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
        <div className="flex h-full items-center justify-center text-muted-foreground">
          Немає фото
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Mobile: swipeable snap strip (vertical page scroll stays native) */}
      <div className="relative md:hidden">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-xl border border-border/70 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {validImages.map((src, idx) => (
            <div
              key={`${src}-${idx}`}
              className="relative aspect-square w-full shrink-0 snap-start snap-always overflow-hidden bg-muted"
            >
              <button
                type="button"
                onClick={() => openZoom(idx)}
                aria-label={`Фото ${idx + 1} з ${validImages.length} — відкрити на весь екран`}
                className="absolute inset-0 h-full w-full cursor-zoom-in"
              >
                <Image
                  src={src}
                  alt={idx === 0 ? name : `${name} — фото ${idx + 1}`}
                  fill
                  preload={idx === 0}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                />
              </button>
            </div>
          ))}
        </div>
        {validImages.length > 1 && (
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
            {safeIndex + 1} / {validImages.length}
          </div>
        )}
      </div>

      {/* Desktop: main image + thumbnails */}
      <div className="relative hidden aspect-square overflow-hidden rounded-xl border border-border/70 bg-muted/40 md:block">
        {current && (
          <button
            type="button"
            onClick={() => openZoom(safeIndex)}
            aria-label={`Фото ${safeIndex + 1} з ${validImages.length} — відкрити на весь екран`}
            className="absolute inset-0 h-full w-full cursor-zoom-in"
          >
            <Image
              src={current}
              alt={name}
              fill
              preload={safeIndex === 0}
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </button>
        )}
      </div>

      {validImages.length > 1 && (
        <div className="hidden gap-2 overflow-x-auto pb-1 md:flex">
          {validImages.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => selectImage(idx)}
              aria-label={`Фото ${idx + 1} з ${validImages.length}`}
              aria-current={idx === safeIndex ? 'true' : undefined}
              className={cn(
                'relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-muted/40 transition-colors',
                idx === safeIndex ? 'border-brand' : 'border-border/60 hover:border-foreground/30'
              )}
            >
              <Image
                src={src}
                alt={`${name} — фото ${idx + 1}`}
                fill
                sizes="64px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-label={`Фото ${zoomIndex + 1} з ${validImages.length} — ${name}`}
        onClose={handleDialogClose}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeZoom()
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-black p-0 text-white backdrop:bg-black/80"
      >
        <div className="relative h-full w-full">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between p-3"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
          >
            <span className="pointer-events-auto rounded-full bg-black/60 px-3 py-1 text-sm font-medium">
              {zoomIndex + 1} / {validImages.length}
            </span>
            <button
              type="button"
              onClick={closeZoom}
              aria-label="Закрити фото"
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          <div
            ref={viewportRef}
            className="relative h-full w-full touch-none overflow-hidden select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={(e) => {
              if (e.target === e.currentTarget && !movedRef.current) closeZoom()
            }}
          >
            <div ref={zoomLayerRef} className="pointer-events-none absolute inset-0 will-change-transform">
              {validImages[zoomIndex] && (
                <Image
                  src={validImages[zoomIndex]}
                  alt={`${name} — фото ${zoomIndex + 1}`}
                  fill
                  sizes="100vw"
                  draggable={false}
                  className="pointer-events-none object-contain select-none"
                />
              )}
            </div>
          </div>
        </div>
      </dialog>
    </div>
  )
}
