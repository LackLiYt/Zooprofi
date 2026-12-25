import { ProductCardSkeleton } from '@/components/product-card-skeleton'

export default function CartLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12" aria-hidden="true">
      <div className="mx-auto max-w-xl rounded-2xl border bg-card p-8 text-center shadow-xs sm:p-10">
        <div className="mx-auto mb-4 h-14 w-14 animate-pulse rounded-full bg-muted" />
        <div className="mx-auto mb-2 h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="mx-auto mb-6 space-y-2">
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
          <div className="mx-auto h-4 w-2/3 animate-pulse rounded bg-muted" />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" />
          <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" />
        </div>
      </div>
      <div className="mt-10">
        <div className="mb-4 h-7 w-56 animate-pulse rounded bg-muted" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  )
}
