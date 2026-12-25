import { QueryState } from "@/components/states/query-state"
import { Skeleton } from "@/components/ui/skeleton"
import type { FreeTimeHelpDto, PersonRefDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { writerName } from "@/lib/names"
import { PersonSection } from "@/pages/show/people/person-section"
import { hoursOf, type FreeDay } from "@/pages/show/people/person-summary"
import { useTexts } from "@/texts"

/** Enough to see whether a date could work. The planner compares everybody. */
const SHOWN = 4

/** When this person is free in the next two weeks, a line for each day, and who said so. */
export function PersonFreeTime({
  person,
  isMe,
  days,
  help,
  isError,
  onRetry,
}: {
  person: PersonRefDto
  /** The reader's own row. */
  isMe: boolean
  /** Null while loading. */
  days: FreeDay[] | null
  /** What others have changed. */
  help: FreeTimeHelpDto | null
  isError: boolean
  onRetry: () => void
}) {
  const t = useTexts("show")
  const words = t.people.freeTime
  const format = useFormat()
  // One more line is no longer than the one that would count it.
  const shown = days?.slice(0, days.length === SHOWN + 1 ? SHOWN + 1 : SHOWN)
  const more = (days?.length ?? 0) - (shown?.length ?? 0)
  const none = days?.length === 0
  const { byOther, byThem } = t.freeTime.fill
  const saidBy = help
    ? byOther({
        by: help.by.map((writer) => writerName(t, writer)),
        changed: help.removed.length > 0,
      })
    : isMe
      ? null
      : byThem({ name: person.name })
  return (
    <PersonSection title={t.common.pages.freeTime}>
      <QueryState
        isLoading={days === null}
        isError={isError}
        hasData={days !== null}
        what={words.what}
        onRetry={onRetry}
        skeleton={<Skeleton className="h-6" />}
      >
        {none ? (
          <p>{words.none}</p>
        ) : (
          <ul className="grid gap-1">
            {shown?.map((day) => (
              <li
                key={day.ymd}
                className="flex flex-wrap justify-between gap-x-4"
              >
                {format.dayShort(new Date(day.times[0].start).toISOString())}
                <span className="text-muted-foreground">
                  {words.times(hoursOf(day, format.timeZone))}
                </span>
              </li>
            ))}
            {more > 0 && (
              <li className="text-muted-foreground">{words.more(more)}</li>
            )}
          </ul>
        )}
        {!none && saidBy && (
          <p className="mt-1 text-sm text-pretty wrap-anywhere text-muted-foreground">
            {saidBy}
          </p>
        )}
      </QueryState>
    </PersonSection>
  )
}
