import { AudioLines } from "lucide-react"

import { cn } from "@/lib/utils"

export function LossifyLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="group/logo flex min-w-0 items-center gap-2.5">
      {/* The mark is the one place primary and the mint brand accent meet: the
          mint ring only completes on hover, which keeps mint sparse. */}
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground ring-0 ring-brand/0 transition-[box-shadow,transform] duration-(--duration-base) ease-(--ease-standard) group-hover/logo:scale-105 group-hover/logo:ring-2 group-hover/logo:ring-brand/60">
        <AudioLines
          className="size-4 transition-transform duration-(--duration-slow) ease-(--ease-signal) group-hover/logo:scale-x-110"
          aria-hidden="true"
        />
      </span>
      {!compact && (
        <span className="truncate text-sm font-semibold tracking-normal">
          Lossify
        </span>
      )}
    </div>
  )
}

export function LossifyWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-sm font-semibold tracking-normal", className)}>
      Lossify
    </span>
  )
}
