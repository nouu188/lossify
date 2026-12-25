import { MoveRight } from "lucide-react"

import { KeyName } from "@/components/shared/key-name"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** The key a song is performed in, with its change if it has one: "G", "C → D". Nothing set: a quiet "No key". */
export function ToneShift({
  from,
  to,
  className,
}: {
  from?: string | null
  to?: string | null
  className?: string
}) {
  const t = useTexts()
  const start = from || to
  if (!start)
    return (
      <span className={cn("text-muted-foreground", className)}>
        {t.music.noKey}
      </span>
    )
  const changed = !!from && !!to && to !== from
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 wrap-anywhere",
        className
      )}
    >
      <KeyName value={start} />
      {changed && (
        <>
          <MoveRight className="size-[0.9em] opacity-60" aria-hidden="true" />
          <span className="sr-only">{t.music.changesTo}</span>
          <KeyName value={to} />
        </>
      )}
    </span>
  )
}
