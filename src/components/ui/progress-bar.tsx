import * as React from 'react'

export function ProgressBar({
  progress = 50,
  label = 'Novice',
}: {
  progress?: number
  label?: string
}) {
  const filledWidth = Math.max(0, Math.min(100, progress))

  return (
    <div
      className="relative h-5 w-full overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={filledWidth}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Рівень ${label}: ${filledWidth}%`}
    >
      <div
        className="h-full rounded-full bg-brand transition-all duration-500 ease-out"
        style={{ width: `${filledWidth}%` }}
      />
      <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-text-on-brand">
        {label} · {filledWidth}%
      </div>
    </div>
  )
}
