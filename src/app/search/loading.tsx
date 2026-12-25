import { ProductCardSkeleton } from '@/components/product-card-skeleton'

export default function SearchLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8" aria-hidden="true">
      <div className="mb-8 h-11 animate-pulse rounded-lg bg-muted" />
      <div className="mb-6 h-16 animate-pulse rounded-lg bg-muted" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )
}
