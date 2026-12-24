'use client'

import { useState } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'

interface ProductGalleryProps {
  images: string[]
  name: string
}

export function ProductGallery({ images, name }: ProductGalleryProps) {
  const validImages = images.filter((src) => typeof src === 'string' && src.trim().length > 0)
  const [activeIndex, setActiveIndex] = useState(0)
  const current = validImages[activeIndex] ?? validImages[0] ?? null

  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
        {current ? (
          <Image
            src={current}
            alt={name}
            fill
            preload={activeIndex === 0}
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            Немає фото
          </div>
        )}
      </div>

      {validImages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {validImages.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Фото ${idx + 1} з ${validImages.length}`}
              aria-current={idx === activeIndex ? 'true' : undefined}
              className={cn(
                'relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 bg-muted transition-colors',
                idx === activeIndex ? 'border-brand' : 'border-transparent hover:border-gray-300'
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
    </div>
  )
}
