import { type ReactNode, type Ref, useId, useRef, useState } from "react"

import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Interval } from "@/contracts/logic"
import { freeTimeSaid } from "@/lib/free-time"
import { memberName } from "@/lib/names"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import { BestTimes } from "@/pages/show/rehearsals/planner/best-times"
import { everyHour } from "@/pages/show/rehearsals/planner/late-parts"
import type {
  PlannerData,
  useConsequences,
} from "@/pages/show/rehearsals/planner/use-consequences"
import { useTexts } from "@/texts"

/** The two ways to a time: a list of the best ones, and every hour of a week. */
export function FindTime({
  data: { freeTime, memberById, meId, now, timeZone },
  facts,
  placeRef,
  songsPicked,
  durationMinutes,
  usualStart,
  chosen,
  several,
  byHour,
  onByHour,
  week,
  onWeek,
  reminderFor,
  onPick,
}: {
  data: PlannerData
  facts: ReturnType<typeof useConsequences>
  /** Where the times are, for whoever comes to see them. */
  placeRef: Ref<HTMLDivElement>
  /** Or everybody: then it is not the songs that are missing when there is nobody. */
  songsPicked: boolean
  durationMinutes: number
  usualStart: string
  chosen: Interval[]
  /** More than one can be chosen. */
  several: boolean
  byHour: boolean
  onByHour: (byHour: boolean) => void
  /** Monday of the week with every hour. null: nobody has chosen one yet. */
  week: string | null
  onWeek: (monday: string) => void
  /** null: nobody but the reader is missing. `monday`: about that week. */
  reminderFor: (ids: string[], monday?: string) => string | null
  onPick: (start: number, hour?: Interval) => void
}) {
  const t = useTexts("show")
  const { times, who } = t.planner
  const id = useId()
  const title = useRef<HTMLHeadingElement>(null)
  const { calledIds, noFreeTimeIds, bestTimes, situation } = facts
  // Only what somebody opens: among many people nearly every hour has a half of one of them in it. It stays while they
  // look at the best times.
  const [open, setOpen] = useState<number[]>([])

  /** `about`: the id of the sentence that says who is missing. */
  const ask = (ids: string[], monday: string | undefined, about: string) => {
    const reminder = reminderFor(ids, monday)
    return (
      reminder && (
        <div className="flex flex-wrap gap-2">
          <CopyButton
            text={reminder}
            what={t.shared.send.reminder}
            aria-describedby={about}
          />
          <FillFreeTimeButton
            people={ids
              .filter((memberId) => memberId !== meId)
              .map((memberId) => ({
                memberId,
                name: memberName(t, memberById, memberId),
              }))}
            week={monday}
            aria-describedby={about}
            fallbackFocus={() => title.current}
          />
        </div>
      )
    )
  }

  const best = (): ReactNode => {
    const about = `${id}-ask`
    const isNobody = noFreeTimeIds.length === calledIds.length
    if (isNobody || bestTimes.length === 0)
      return (
        <div className="grid justify-items-start gap-3">
          <Hint id={about}>
            {isNobody
              ? times.nobodyMarked(facts.untilShow)
              : times.none(facts.untilShow)}
          </Hint>
          {ask(noFreeTimeIds, undefined, about)}
        </div>
      )
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
        <p className="mb-1 text-sm text-pretty text-muted-foreground">
          {times.bestOf(facts.untilShow)}
        </p>
        <BestTimes
          windows={bestTimes}
          durationMinutes={durationMinutes}
          usualStart={usualStart}
          chosenStarts={chosen.map(({ start }) => start)}
          several={several}
          nameOf={(memberId) => memberName(t, memberById, memberId)}
          saidAbout={(memberId, start) =>
            noFreeTimeIds.includes(memberId)
              ? "nothing"
              : freeTimeSaid(
                  situation?.slotsByMember.get(memberId) ?? [],
                  start,
                  now,
                  timeZone
                )
          }
          onPick={onPick}
        />
        {noFreeTimeIds.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <Hint id={about} className="flex-1 basis-64">
              {times.someUnknown({
                unknown: noFreeTimeIds.length,
                called: calledIds.length,
              })}
            </Hint>
            {ask(noFreeTimeIds, undefined, about)}
          </div>
        )}
      </div>
    )
  }

  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-3"
    >
      <div className="grid gap-2">
        <h3
          ref={title}
          id={id}
          tabIndex={-1}
          className="text-sm font-semibold outline-none"
        >
          {times.find}
        </h3>
        {situation && (
          <ToggleGroup
            aria-labelledby={id}
            variant="segmented"
            spacing={1}
            className="max-sm:w-full"
            value={[byHour ? "hours" : "best"]}
            onValueChange={([next]) => next && onByHour(next === "hours")}
          >
            <ToggleGroupItem value="best" className="max-sm:flex-1">
              {times.best}
            </ToggleGroupItem>
            <ToggleGroupItem value="hours" className="max-sm:flex-1">
              {times.everyHour}
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {/* Whoever comes to see the hours has all of them in sight: on a small phone they begin at the upper edge, elsewhere
          under the switch. The page counts from 4.75rem below that edge, for the header that other pages have. */}
      <div
        ref={placeRef}
        className="@container scroll-mt-[-4.25rem] pointer-fine:scroll-mt-6 [@media(min-height:52rem)]:scroll-mt-6"
      >
        {!situation ? (
          <div className="grid justify-items-start gap-3">
            <Hint>{times.notLoaded}</Hint>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={freeTime.refetch}
            >
              {t.common.retry}
            </Button>
          </div>
        ) : calledIds.length === 0 ? (
          <Hint>{songsPicked ? who.called(0) : times.songsFirst}</Hint>
        ) : byHour ? (
          <everyHour.Part
            situation={situation}
            chosen={chosen}
            several={several}
            durationMinutes={durationMinutes}
            usualStart={usualStart}
            week={week}
            onWeek={onWeek}
            open={open}
            onOpen={setOpen}
            onPick={onPick}
            ask={ask}
            meanwhile={<Skeleton className="h-96" />}
          />
        ) : (
          best()
        )}
      </div>
    </section>
  )
}

function Hint({
  id,
  className,
  children,
}: {
  id?: string
  className?: string
  children: ReactNode
}) {
  return (
    <p
      id={id}
      className={`text-pretty text-muted-foreground ${className ?? ""}`}
    >
      {children}
    </p>
  )
}
