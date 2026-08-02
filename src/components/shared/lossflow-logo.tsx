import { AudioLines } from "lucide-react"

import { cn } from "@/lib/utils"

export function LossifyLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <AudioLines className="size-4" aria-hidden="true" />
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
