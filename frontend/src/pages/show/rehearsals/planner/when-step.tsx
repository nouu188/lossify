import { ChevronDown } from "lucide-react"
import type { ReactNode } from "react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"
import { askedAgainWhenLonger } from "@/pages/show/rehearsals/planner/chosen-times"
import { timeFields } from "@/pages/show/rehearsals/planner/late-parts"
import { untilMidnight } from "@/pages/show/rehearsals/planner/until-midnight"
import type { PlannerData } from "@/pages/show/rehearsals/planner/use-consequences"
import type { StepProps } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import {
  addMinutesToHm,
  DURATIONS,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

/**
 * When it is. A new rehearsal gets a length and then one of the suggested times, `children`. A booked one opens at its
 * start, ready to change, with everything else folded away. Without suggestions there is nothing to unfold. When everybody
 * chooses, `several` takes the place of the one time.
 */
export function WhenStep({
  data,
  askedAgain,
  several,
  onlyTimes,
  children,
  ...step
}: StepProps & {
  data: PlannerData
  /** How many people have answered and have to answer again. */
  askedAgain: number
  several: ReactNode
  /** Other times for a rehearsal that has one, and whose length stays. */
  onlyTimes: boolean
  children: ReactNode
}) {
  const t = useTexts("show")
  const { when } = t.planner
  const format = useFormat()
  const { rehearsal, poll, meId } = data
  if (several) {
    const people =
      poll && step.values.durationMinutes > poll.minutes
        ? askedAgainWhenLonger(poll.times, meId)
        : 0
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        {onlyTimes && rehearsal ? (
          <p className="text-pretty">
            {t.shared.poll.present({
              when: format.when(rehearsal.startsAt, rehearsal.endsAt),
            })}
          </p>
        ) : (
          <div className="grid gap-3">
            <HowLong {...step} forSeveral />
            <p
              role="status"
              className="text-sm font-medium text-pretty text-warning-text empty:hidden"
            >
              {people > 0 &&
                poll &&
                t.polls.planner.longer({ people, minutes: poll.minutes })}
            </p>
          </div>
        )}
        {children}
        {several}
      </div>
    )
  }
  const editing = rehearsal !== undefined
  const fields = (
    <div className="grid gap-3">
      <timeFields.Part
        startHere={editing}
        data={data}
        {...step}
        // Three fields with their labels, the date in a line of its own until there is enough room, and how far away it is.
        meanwhile={
          <div
            className={
              step.values.date ? "h-42.5 @[27rem]:h-21.5" : "h-36 @[27rem]:h-15"
            }
          />
        }
      />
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

/** `forSeveral`: the times have their own beginnings, and only one that is typed in moves so that it ends by midnight. */
export function HowLong({
  values,
  change,
  forSeveral = false,
}: StepProps & { forSeveral?: boolean }) {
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
          const length = Number(next[0])
          const start =
            forSeveral && length > untilMidnight(values.start)
              ? addMinutesToHm("00:00", 24 * 60 - length)
              : values.start
          change({
            durationMinutes: length,
            start,
            end: addMinutesToHm(start, length),
            // Looked at again: a longer one may not end on its day any more.
            times: values.times,
          })
        }}
      >
        {durations.map((m) => (
          // On a phone they share one line, also with "2 tiếng rưỡi" among them. A second one would push the fields
          // below away from the finger that has just changed the end.
          <ToggleGroupItem
            key={m}
            value={String(m)}
            disabled={
              !forSeveral && m !== minutes && m > untilMidnight(values.start)
            }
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
