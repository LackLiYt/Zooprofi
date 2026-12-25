export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col rounded-lg border bg-card p-3" aria-hidden="true">
      <div className="mb-2 aspect-square animate-pulse rounded-md bg-muted" />
      <div className="mb-1 h-4 w-1/2 animate-pulse rounded bg-muted" />
      <div className="mb-1.5 h-3 w-2/5 animate-pulse rounded bg-muted" />
      <div className="mb-2 space-y-1.5">
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
      </div>
      <div className="mt-auto h-6 w-1/3 animate-pulse rounded bg-muted" />
    </div>
  )
}
