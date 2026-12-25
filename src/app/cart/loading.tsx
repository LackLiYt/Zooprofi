export default function CartLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12" aria-hidden="true">
      <div className="mx-auto h-[360px] max-w-xl animate-pulse rounded-2xl bg-muted" />
      <div className="mt-12 h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[340px] animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    </div>
  )
}
