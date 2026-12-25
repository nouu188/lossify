import { Button } from "@/components/ui/button"
import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Someone else changed the record while you edited it. */
export function ConflictNotice({
  name,
  what,
  changedAt,
  onUseTheirs,
  onApplyMine,
  className,
}: {
  /** Leave out when the server did not say who it was. */
  name?: string
  /** What is different now, e.g. "the place and the note". */
  what?: string
  /** Leave out when the server did not say when. */
  changedAt?: string
  onUseTheirs: () => void
  onApplyMine: () => void
  className?: string
}) {
  const { conflict: words } = useTexts().shared
  const format = useFormat()
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <p>
        {words.text({
          who: name,
          what,
          ago: changedAt && format.ago(changedAt),
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onUseTheirs}>
          {name ? words.useTheirs({ name }) : words.useOther}
        </Button>
        <Button type="button" size="sm" onClick={onApplyMine}>
          {words.keepMine}
        </Button>
      </div>
    </div>
  )
}
