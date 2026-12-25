export default function Loading() {
  return (
    <div className="min-h-[100dvh]" aria-hidden="true">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="aspect-[16/9] max-h-[420px] w-full animate-pulse rounded-xl bg-muted" />
        <div className="mt-6 h-6 w-64 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      </div>
    </div>
  )
}
