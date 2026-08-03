import { MoveRight } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * `Lên tone` is a key change, so it reads as a move from one key to another
 * rather than as a lone value. Showing both keys with an arrow between them
 * says what actually happens; a bare "D" left the reader to remember the
 * original key.
 */
export function ToneShift({
  from,
  to,
  className,
}: {
  /** The performance tone the song starts in. */
  from?: string
  /** The tone it changes to. */
  to?: string
  className?: string
}) {
  if (!to) {
    return <span className={cn("text-muted-foreground", className)}>—</span>
  }

  if (!from) {
    return <span className={cn("font-medium", className)}>{to}</span>
  }

  return (
    <span
      className={cn("group/tone inline-flex items-center gap-1.5", className)}
      title={`Key change from ${from} to ${to}`}
    >
      <span className="text-muted-foreground">{from}</span>
      <MoveRight
        className="size-3.5 text-muted-foreground transition-transform duration-(--duration-base) ease-(--ease-signal) group-hover/tone:translate-x-0.5"
        aria-hidden="true"
      />
      <span className="font-medium text-foreground">{to}</span>
      <span className="sr-only">
        key change from {from} to {to}
      </span>
    </span>
  )
}
