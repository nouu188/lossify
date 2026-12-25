import { ChevronDown } from "lucide-react"
import { useRef, type ReactNode } from "react"

import { DateField } from "@/components/shared/date-field"
import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { LIMITS } from "@/contracts/constants"
import { zonedToInstant } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { minutesBetweenHm } from "@/lib/clock"
import { cn } from "@/lib/utils"
import { Legend, ShowDay } from "@/pages/show/rehearsals/month-overview"
import { plannedDays } from "@/pages/show/rehearsals/planner/planned-days"
import type { PlannerData } from "@/pages/show/rehearsals/planner/use-consequences"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import {
  addMinutesToHm,
  DURATIONS,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

/**
 * When it is. A new rehearsal gets a length and then one of the suggested times, `children`. A booked one opens at its
 * start, ready to change, with everything else folded away. Without suggestions there is nothing to unfold.
 */
export function WhenStep({
  data,
  askedAgain,
  children,
  ...step
}: StepProps & {
  data: PlannerData
  /** How many people have answered and have to answer again. */
  askedAgain: number
  children: ReactNode
}) {
  const { when } = useTexts("show").planner
  const editing = data.rehearsal !== undefined
  const fields = (
    <div className="grid gap-3">
      <TimeFields startHere={editing} data={data} {...step} />
      <p
        role="status"
        className="text-sm font-medium text-pretty text-warning-text empty:hidden"
      >
        {askedAgain > 0 && when.askedAgain(askedAgain)}
      </p>
    </div>
  )
  if (!editing)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <HowLong {...step} />
        {children}
        {fields}
      </div>
    )
  if (!children) return fields
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {fields}
      <details className="group">
        <summary className="flex min-h-11 w-fit list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          {when.betterTime}
          <ChevronDown
            className="size-4 transition-transform duration-(--duration-base) group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 pt-3">
          <HowLong {...step} />
          {children}
        </div>
      </details>
    </div>
  )
}

const untilMidnight = (start: string) => minutesBetweenHm(start, "24:00")

function HowLong({ values, change }: StepProps) {
  const t = useTexts("show")
  const { durationMinutes: minutes } = values
  const isUsual = DURATIONS.includes(minutes)
  const durations = isUsual
    ? DURATIONS
    : [...DURATIONS, minutes].sort((a, b) => a - b)
  return (
    <div className="grid gap-2">
      <p id="duration" className="text-sm font-semibold">
        {t.planner.when.howLong}
      </p>
      <ToggleGroup
        aria-labelledby="duration"
        variant="segmented"
        spacing={1}
        className="max-sm:w-full"
        value={[String(minutes)]}
        onValueChange={(next) => {
          if (!next[0]) return
          change({
            durationMinutes: Number(next[0]),
            end: addMinutesToHm(values.start, Number(next[0])),
          })
        }}
      >
        {durations.map((m) => (
          // On a phone they share one line, also with "2 tiếng rưỡi" among them. A second one would push the fields
          // below away from the finger that has just changed the end.
          <ToggleGroupItem
            key={m}
            value={String(m)}
            disabled={m !== minutes && m > untilMidnight(values.start)}
            className={cn(
              "max-sm:grow max-sm:px-1",
              !isUsual && "max-[24rem]:px-0 max-[24rem]:text-xs"
            )}
          >
            {t.units.minutes(m)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

/**
 * Date, start and end. The end moves along with the start, so a rehearsal keeps its length. Midnight cuts it short, and
 * an earlier start brings the rest back.
 */
function TimeFields({
  startHere,
  data,
  values,
  change,
  errorFor,
}: StepProps & {
  /** The start time has the focus: it is what people come to change. */
  startHere: boolean
  data: PlannerData
}) {
  const t = useTexts("show")
  const { when } = t.planner
  const format = useFormat()
  const marks = plannedDays(t.rehearsals.calendar, data)
  const cut = useRef<{ wanted: number; left: number }>(null)
  const startAt = (start: string) => {
    const { durationMinutes } = values
    const wanted =
      cut.current?.left === durationMinutes
        ? cut.current.wanted
        : durationMinutes
    const left = Math.min(wanted, untilMidnight(start))
    cut.current = left < wanted ? { wanted, left } : null
    change({ start, end: addMinutesToHm(start, left), durationMinutes: left })
  }
  const daysAway =
    values.date &&
    format.daysUntil(
      zonedToInstant(values.date, "12:00", format.timeZone).toISOString(),
      data.now
    )
  const described = (field: "start" | "end") => ({
    id: field,
    "aria-invalid": errorFor(field) ? true : undefined,
    "aria-describedby": errorFor(field) && `${field}-error`,
  })
  return (
    // The date needs more room than the times, and gets a line of its own until there is enough.
    <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 @max-[16rem]:grid-cols-1 @[27rem]:grid-cols-[1.7fr_1fr_1fr]">
      <div className="grid gap-1.5 @max-[27rem]:col-span-full">
        <Label htmlFor="date">{when.date}</Label>
        <DateField
          id="date"
          value={values.date}
          onChange={(date) => change({ date })}
          error={errorFor("date")}
          aria-describedby={values.date ? "date-away" : undefined}
          marks={marks}
          legend={
            <>
              {marks.size > 1 && (
                <Legend swatch="ink-mark">{t.rehearsals.calendar.any}</Legend>
              )}
              <ShowDay space={data.space} />
            </>
          }
        />
        {daysAway !== "" && (
          <p
            id="date-away"
            className={cn(
              "text-sm first-letter:uppercase",
              daysAway < 0
                ? "font-medium text-warning-text"
                : "text-muted-foreground"
            )}
          >
            {t.dates.countdown(daysAway)}
          </p>
        )}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="start">{when.start}</Label>
        <TimeSelect
          autoFocus={startHere}
          value={values.start}
          onChange={startAt}
          {...described("start")}
        />
        <FieldError id="start-error" message={errorFor("start")} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="end">{when.end}</Label>
        <TimeSelect
          end={{ of: values.start, maxHours: LIMITS.rehearsalMaxHours }}
          value={values.end}
          onChange={(end) =>
            change({
              end,
              durationMinutes: minutesBetweenHm(values.start, end),
            })
          }
          {...described("end")}
        />
        <FieldError id="end-error" message={errorFor("end")} />
      </div>
    </div>
  )
}
