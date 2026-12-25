import { Check } from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Week } from "@/lib/hour-rows"
import { dayOfYmd } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/**
 * Which of up to four weeks is on show. In a narrow place, or with large text, they stand two by two. Its place has to be
 * an `@container`.
 */
export function WeekSwitch({
  label,
  weeks,
  shown,
  isWide = false,
  onShow,
}: {
  /** "Which week?", only spoken. */
  label: string
  weeks: (Week & {
    /** Puts a tick on it. What the tick says: "filled in" */
    tick?: string
    /** A third line. Its place is there as soon as one of the weeks has it. */
    note?: string
  })[]
  /** `n` of the week. */
  shown: number
  /** As wide as its place, also on a computer. */
  isWide?: boolean
  onShow: (n: number) => void
}) {
  const { freeTime: t, dates } = useTexts()
  const hasNotes = weeks.some(({ note }) => note)
  return (
    <ToggleGroup
      aria-label={label}
      variant="segmented"
      spacing={1}
      value={[String(shown)]}
      onValueChange={([n]) => n && onShow(Number(n))}
      className={cn(
        "flex-nowrap max-sm:w-full @max-[28rem]:w-full @max-[19rem]:grid @max-[19rem]:grid-cols-2",
        isWide && "w-full"
      )}
    >
      {weeks.map(({ n, days, tick, note }) => {
        const span = dates.span({
          first: dayOfYmd(days[0]),
          last: dayOfYmd(days[6]),
        })
        return (
          <ToggleGroupItem
            key={n}
            value={String(n)}
            aria-label={[t.week(n), span, tick, note]
              .filter(Boolean)
              .join(", ")}
            className={cn(
              "h-auto min-h-11 flex-col gap-0 px-3 py-1 leading-tight max-sm:flex-auto max-sm:px-0.5 max-sm:text-[0.8125rem] @max-[28rem]:flex-auto @max-[28rem]:px-0.5 @max-[14rem]:text-[length:min(0.875rem,6.4cqi)]",
              isWide && "flex-1"
            )}
          >
            {t.week(n)}
            <span className="flex items-center gap-0.5 text-xs font-normal text-muted-foreground @max-[14rem]:text-[length:min(0.75rem,5.6cqi)]">
              {tick && (
                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
              )}
              {span}
            </span>
            {hasNotes && (
              <span className="min-h-4 text-xs font-normal text-muted-foreground @max-[14rem]:text-[length:min(0.75rem,5.6cqi)]">
                {note}
              </span>
            )}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
