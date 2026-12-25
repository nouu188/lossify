import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"

/** Day block: weekday, big day number, month. Club time zone. */
export function DateStub({
  iso,
  className,
}: {
  iso: string
  className?: string
}) {
  const { weekday, day, month } = useFormat().dateParts(iso)
  return (
    <time
      dateTime={iso}
      className={cn(
        "flex w-12 shrink-0 flex-col items-center text-center",
        className
      )}
    >
      <span className="text-xs leading-none font-medium text-muted-foreground">
        {weekday}
      </span>
      <span className="font-poster text-3xl leading-[1.15]">{day}</span>
      <span className="text-xs leading-none font-medium text-muted-foreground">
        {month}
      </span>
    </time>
  )
}
