import { useStarting } from "@/app/api/server-watch"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/**
 * For a page that has nothing to show yet: the server is still starting. Too short a wait is worth no word, and the page
 * goes on by itself.
 */
export function StartingNote({ className }: { className?: string }) {
  const { state: t } = useTexts().shared
  const starting = useStarting()
  return (
    // There from the beginning: a voice reads what is put into it later.
    <p
      role="status"
      className={cn(
        "text-pretty text-muted-foreground empty:hidden",
        className
      )}
    >
      {starting === "said" && t.starting}
      {starting === "long" && t.startingLong}
    </p>
  )
}
