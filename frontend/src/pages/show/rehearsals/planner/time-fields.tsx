import { useRef } from "react"

import { DateField } from "@/components/shared/date-field"
import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Label } from "@/components/ui/label"
import { LIMITS } from "@/contracts/constants"
import { zonedToInstant } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { minutesBetweenHm } from "@/lib/clock"
import { cn } from "@/lib/utils"
import { Legend, ShowDay } from "@/pages/show/rehearsals/month-overview"
import { plannedDays } from "@/pages/show/rehearsals/planner/planned-days"
import type { PlannerData } from "@/pages/show/rehearsals/planner/use-consequences"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { untilMidnight } from "@/pages/show/rehearsals/planner/until-midnight"
import { addMinutesToHm } from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

/**
 * Date, start and end. The end moves along with the start, so a rehearsal keeps its length. Midnight cuts it short, and
 * an earlier start brings the rest back.
 */
export function TimeFields({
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
  const described = (field: "start" | "end") => ({
    id: field,
    "aria-invalid": errorFor(field) ? true : undefined,
    "aria-describedby": errorFor(field) && `${field}-error`,
  })
  return (
    // The date needs more room than the times, and gets a line of its own until there is enough.
    <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 @max-[16rem]:grid-cols-1 @[27rem]:grid-cols-[1.7fr_1fr_1fr]">
      <DayField
        data={data}
        value={values.date}
        onChange={(date) => change({ date })}
        error={errorFor("date")}
      />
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

/** The day, with what is planned already in its calendar and how far away it is. */
export function DayField({
  data,
  value,
  onChange,
  error,
}: {
  data: PlannerData
  value: string
  onChange: (date: string) => void
  error: string | undefined
}) {
  const t = useTexts("show")
  const format = useFormat()
  const marks = plannedDays(t.rehearsals.calendar, data)
  // Not under an error. That goes a moment after the day is there: with both, the page would move down and up again.
  const daysAway =
    !error &&
    value &&
    format.daysUntil(
      zonedToInstant(value, "12:00", format.timeZone).toISOString(),
      data.now
    )
  return (
    <div className="grid gap-1.5 @max-[27rem]:col-span-full">
      <Label htmlFor="date">{t.planner.when.date}</Label>
      <DateField
        id="date"
        value={value}
        onChange={onChange}
        error={error}
        aria-describedby={
          typeof daysAway === "number" ? "date-away" : undefined
        }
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
      {typeof daysAway === "number" && (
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
  )
}
