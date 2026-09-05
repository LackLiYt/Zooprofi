import * as React from "react"

export function ProgressBar({ progress = 50, label = "Novice" }: { progress?: number; label?: string }) {
  const filledWidth = Math.max(0, Math.min(100, progress))

  return (
    <div className="relative h-4 w-full rounded-full bg-muted overflow-hidden">
      <div
        className="absolute left-0 top-0 bottom-0 bg-primary transition-colors duration-500 ease-out"
        style={{ width: `${filledWidth}%` }}
      />
      <div
        className="absolute left-0 right-0 flex items-center justify-center text-xs font-medium text-primary-foreground"
      >
        {label}
      </div>
    </div>
  )
}