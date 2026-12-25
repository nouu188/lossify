import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** A failed region keeps its place. `what` reads as "the lineup". */
export function RegionError({
  what,
  onRetry,
  className,
}: {
  what: string
  onRetry?: () => void
  className?: string
}) {
  const t = useTexts()
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm",
        className
      )}
    >
      <p>{t.shared.state.notLoaded({ what })}</p>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t.common.retry}
        </Button>
      )}
    </div>
  )
}
