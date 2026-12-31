'use client'

import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import './product-carousel.css'

interface ProductCarouselProps {
  children: ReactNode
}

export function ProductCarousel({ children }: ProductCarouselProps) {
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ prev: false, next: false })
  const count = Children.count(children)

  useEffect(() => {
    const node = track.current
    if (!node) return
    const update = () => {
      const end = node.scrollWidth - node.clientWidth
      const prev = node.scrollLeft > 2
      const next = node.scrollLeft < end - 2
      setEdges(old => old.prev === prev && old.next === next ? old : { prev, next })
    }
    const observer = new ResizeObserver(update)
    observer.observe(node)
    node.addEventListener('scroll', update, { passive: true })
    const frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      node.removeEventListener('scroll', update)
    }
  }, [count])

  function move(direction: -1 | 1) {
    const node = track.current
    if (!node) return
    const first = node.firstElementChild as HTMLElement | null
    if (!first) return
    const gap = parseFloat(getComputedStyle(node).columnGap) || 0
    const step = first.getBoundingClientRect().width + gap
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const next = Math.max(0, Math.min(node.scrollWidth - node.clientWidth, Math.round(node.scrollLeft / step + direction) * step))
    node.scrollTo({ left: next, behavior: reducedMotion ? 'instant' : 'smooth' })
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 md:py-14" aria-labelledby="bestsellers-title">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 id="bestsellers-title" className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Хіти продажів
        </h2>
        {count > 0 && (
          <div className="hidden gap-2 md:flex" aria-label="Гортання хітів продажів">
            <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label="Попередній товар" aria-controls="bestsellers-track" disabled={!edges.prev} onClick={() => move(-1)}>
              <ChevronLeft size={20} aria-hidden="true" />
            </Button>
            <Button type="button" variant="outline" size="icon" className="size-10 rounded-full" aria-label="Наступний товар" aria-controls="bestsellers-track" disabled={!edges.next} onClick={() => move(1)}>
              <ChevronRight size={20} aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {count > 0 ? (
        <div ref={track} id="bestsellers-track" className="bestsellers-track" role="region" aria-label="Хіти продажів" tabIndex={0}>
          {Children.map(children, child => <div className="bestsellers-slide">{child}</div>)}
        </div>
      ) : (
        <p className="py-8 text-center text-muted-foreground">Товарів поки немає.</p>
      )}
    </section>
  )
}
