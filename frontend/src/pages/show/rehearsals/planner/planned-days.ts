import type { DayMark } from "@/components/shared/month-picker"
import { zonedParts } from "@/contracts/logic"
import { dayOfYmd } from "@/lib/month-grid"
import type { PlannerData } from "@/pages/show/rehearsals/planner/use-consequences"
import type { TextsOf } from "@/texts/packs"

/** For the calendar of the planner: the days that will have another rehearsal of the show, and the day of the show. */
export function plannedDays(
  calendar: TextsOf<"show">["rehearsals"]["calendar"],
  {
    space,
    rehearsal,
    rehearsals,
    now,
    timeZone,
  }: Pick<
    PlannerData,
    "space" | "rehearsal" | "rehearsals" | "now" | "timeZone"
  >
): Map<string, DayMark> {
  const ymdOf = (iso: string) => zonedParts(Date.parse(iso), timeZone).ymd
  const booked = new Map<string, number>()
  for (const { id, startsAt, endsAt } of rehearsals) {
    const ymd = ymdOf(startsAt)
    if (id !== rehearsal?.id && Date.parse(endsAt) > now)
      booked.set(ymd, (booked.get(ymd) ?? 0) + 1)
  }
  const marks = new Map<string, DayMark>(
    [...booked].map(([ymd, count]) => [
      ymd,
      { said: calendar.booked({ day: dayOfYmd(ymd), rehearsals: count }) },
    ])
  )
  const showDay = ymdOf(space.eventAt)
  return marks.set(showDay, {
    said: calendar.showOn(dayOfYmd(showDay)),
    cover: space.cover,
  })
}
