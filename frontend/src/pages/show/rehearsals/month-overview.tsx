import { CoverThumb } from "@/components/shared/cover-thumb"
import type { RehearsalDto, SpaceDto } from "@/contracts/api"
import { todayYmd, zonedParts, zonedToInstant } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { monthsBetween, WEEKDAYS } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const MAX_MONTHS = 3
const CELL = "grid size-9 place-items-center text-sm"

/** The way to the show at a glance: rehearsal days in its ink, the show day as its cover. */
export function MonthOverview({
  space,
  rehearsals,
  memberId,
  now,
  onPickDay,
}: {
  space: SpaceDto
  rehearsals: RehearsalDto[]
  memberId: string | null
  now: number
  onPickDay: (ymd: string) => void
}) {
  const t = useTexts("show")
  const { calendar } = t.rehearsals
  const format = useFormat()
  const today = todayYmd(format.timeZone, now)
  const showDay = zonedParts(Date.parse(space.eventAt), format.timeZone).ymd
  const months = monthsBetween(today, showDay, MAX_MONTHS)

  const byDay = new Map<string, { count: number; mine: boolean }>()
  for (const r of rehearsals) {
    const { ymd } = zonedParts(Date.parse(r.startsAt), format.timeZone)
    const day = byDay.get(ymd) ?? { count: 0, mine: false }
    byDay.set(ymd, {
      count: day.count + 1,
      mine:
        day.mine || (memberId !== null && r.calledMemberIds.includes(memberId)),
    })
  }
  const marks = [...byDay.values()]
  const noon = (ymd: string) =>
    zonedToInstant(ymd, "12:00", format.timeZone).toISOString()

  return (
    <nav aria-label={calendar.byDate} className="grid gap-6">
      {months.map((month) => {
        return (
          <div key={month.id}>
            <p className="px-2 font-semibold">
              {t.dates.monthAndYear(format.dayOf(noon(month.days[0])))}
            </p>
            <div className="mt-1 grid w-fit grid-cols-7">
              {WEEKDAYS.map((d) => (
                <span
                  key={d}
                  aria-hidden="true"
                  className={cn(CELL, "text-xs text-muted-foreground")}
                >
                  {t.dates.weekdayNarrow(d)}
                </span>
              ))}
              {month.days.map((ymd, i) => {
                const mark = byDay.get(ymd)
                const day = Number(ymd.slice(8))
                const style =
                  i === 0 ? { gridColumnStart: month.offset + 1 } : undefined
                const date = format.dayOf(noon(ymd))
                if (ymd === showDay)
                  return (
                    <span
                      key={ymd}
                      style={style}
                      role="img"
                      aria-label={calendar.showOn(date)}
                      className={CELL}
                    >
                      <CoverThumb cover={space.cover} className="size-8" />
                    </span>
                  )
                if (!mark)
                  return (
                    <span
                      key={ymd}
                      style={style}
                      aria-hidden="true"
                      className={cn(
                        CELL,
                        ymd === today
                          ? "font-semibold underline underline-offset-4"
                          : "text-muted-foreground"
                      )}
                    >
                      {day}
                    </span>
                  )
                return (
                  <span key={ymd} style={style} className={CELL}>
                    <button
                      type="button"
                      onClick={() => onPickDay(ymd)}
                      aria-label={calendar.booked({
                        day: date,
                        rehearsals: mark.count,
                      })}
                      className={cn(
                        "size-8 rounded-full font-semibold transition-opacity duration-(--duration-fast) hover:opacity-80",
                        mark.mine
                          ? "bg-primary text-primary-foreground"
                          : "ink-mark text-ink-text"
                      )}
                    >
                      {day}
                    </button>
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}
      <ul className="grid gap-1.5 px-2 text-sm text-muted-foreground">
        {marks.some((m) => m.mine) && (
          <Legend swatch="bg-primary">{calendar.withYou}</Legend>
        )}
        {marks.some((m) => !m.mine) && (
          <Legend swatch="ink-mark">
            {memberId ? calendar.withoutYou : calendar.any}
          </Legend>
        )}
        <ShowDay space={space} />
      </ul>
    </nav>
  )
}

/** Under a month: what the cover in it means. */
export function ShowDay({ space }: { space: SpaceDto }) {
  const { calendar } = useTexts("show").rehearsals
  const format = useFormat()
  return (
    <li className="flex items-center gap-2">
      <CoverThumb cover={space.cover} className="size-4" />
      {calendar.showDay(format.dayOf(space.eventAt))}
    </li>
  )
}

/** Under a month: what a colour in it means. */
export function Legend({
  swatch,
  children,
}: {
  swatch: string
  children: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className={cn("size-4 rounded-full", swatch)} />
      {children}
    </li>
  )
}
