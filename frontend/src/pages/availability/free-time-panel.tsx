import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { Check, Loader2 } from "lucide-react"

import { PendingButton } from "@/components/shared/pending-button"
import { WeekSwitch } from "@/components/shared/week-switch"
import { LiveRegion } from "@/components/states/live-region"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import type { FreeTimeHelpDto, PersonRefDto } from "@/contracts/api"
import { FREE_DAYS_AHEAD, FREE_HOURS } from "@/contracts/constants"
import {
  addDaysYmd,
  applyChange,
  blocksToWrite,
  coversRange,
  DAY,
  type FreeTimeChange,
  type Interval,
  mergeIntervals,
  overlaps,
  subtractIntervals,
  todayYmd,
  zonedToInstant,
  zoneOffsetMinutes,
} from "@/contracts/logic"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useNow } from "@/hooks/use-now"
import { type DayPart, rowsOf, weeksAhead, weekToOpen } from "@/lib/hour-rows"
import { dayOfYmd, mondayOf } from "@/lib/month-grid"
import { writerName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { isRefusal, problemMessage } from "@/lib/problem"
import { describeZone } from "@/lib/time-zones"
import {
  clockOf,
  copiesFor,
  emptyWeeksAfter,
  freeOnDay,
  halfHours,
  slotsOn,
  wayBack,
  weekBefore,
  weekdayEvenings,
  WEEKS_BACK,
  within,
} from "@/pages/availability/free-hours"
import { HelpedNote } from "@/pages/availability/helped-note"
import { type BoardCell, HourBoard } from "@/pages/availability/hour-board"
import { hoursText } from "@/pages/availability/hour-blocks"
import { usePutBack } from "@/pages/availability/use-put-back"
import { useSlots } from "@/pages/availability/use-slots"
import { useTexts } from "@/texts"
import type { Day } from "@/texts/day"

const DayTimesDialog = lazy(async () => ({
  default: (await import("@/pages/availability/day-times-dialog"))
    .DayTimesDialog,
}))

/**
 * Free time: one of the next four weeks to paint, saved as it goes. The reader's own, or that of a `person` they fill it
 * in for. The page or sheet around it brings the heading.
 */
export function FreeTimePanel({
  person,
  week: asked,
  onWeek,
  onFilled,
}: {
  person?: PersonRefDto
  /** Monday of the week that somebody needs to know, "2027-01-04". It opens on that one, if it is one of the four. */
  week?: string
  /** Another week is on show. */
  onWeek?: (monday: string) => void
  /** Whether the planner has something to go by now, by the rule of the reminders. */
  onFilled?: (isFilled: boolean) => void
}) {
  const texts = useTexts()
  const t = texts.freeTime
  const format = useFormat()
  const tz = format.timeZone
  const now = useNow()
  const today = todayYmd(tz, now)
  const midnight = (ymd: string) => zonedToInstant(ymd, "00:00", tz)
  const monday = mondayOf(today)
  const { slots, help, isReady, error, refetch, change, status } = useSlots(
    {
      from: midnight(addDaysYmd(monday, -WEEKS_BACK * 7)).toISOString(),
      to: midnight(addDaysYmd(monday, 4 * 7)).toISOString(),
    },
    person
  )

  const weeks = weeksAhead(FREE_HOURS, tz, now)
  const [first, setFirst] = useState(
    () => asked ?? weekToOpen(weeks, FREE_HOURS, tz, now)?.days[0]
  )
  // The page may stay open until that week is over.
  const week =
    weeks.find(({ days }) => days[0] === first) ??
    weekToOpen(weeks, FREE_HOURS, tz, now)!
  const { n, days } = week

  const id = useId()
  const isTouch = useMediaQuery("(pointer: coarse)")
  const top = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState("")
  const [dialog, setDialog] = useState<{
    id: number
    ymd: string
    /** The seven days that were on the board. The page may stay open until they are over. */
    week: string[]
    /** What was free when it opened. Saving replaces exactly this: somebody else may add more to the day meanwhile. */
    times: Interval[]
    open: boolean
  } | null>(null)
  const isSaving = status === "saving"

  // The note goes when the last open time is the reader's own word. Its place stays while they paint, or the cell under
  // their finger would move. It says that this is saved then: an empty place would look as if something is missing.
  const note = useRef<HTMLDivElement>(null)
  const [noteHeight, setNoteHeight] = useState<number>()
  const end = useRef<HTMLButtonElement>(null)
  useFocusAfterRemoval(help ? 1 : 0, person ? end : note)
  // It closes once it is off the screen, in browsers that hold the rest in its place then.
  const isPlaceEmpty = !help && Boolean(noteHeight)
  useEffect(() => {
    if (!isPlaceEmpty || !note.current) return
    const place = note.current
    if (!("overflowAnchor" in place.style)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setNoteHeight(undefined)
    })
    observer.observe(place)
    return () => observer.disconnect()
  }, [isPlaceEmpty])
  // It can grow as well: an hour taken out of "4 weeks" gets a line of its own. Then the page goes along with it, unless
  // the browser has done that already: some do, for some of what is on the screen.
  const lastHeight = useRef(0)
  useLayoutEffect(() => {
    if (!noteHeight || !note.current || !top.current) return
    const { style } = note.current
    style.height = `${lastHeight.current}px`
    const { top: before } = top.current.getBoundingClientRect()
    style.height = ""
    const { top: after } = top.current.getBoundingClientRect()
    if (after !== before)
      window.scrollBy({ top: after - before, behavior: "instant" })
    lastHeight.current = note.current.offsetHeight
  }, [help, noteHeight])

  /** What stood under a pale heading before a press filled it. If the next press clears it, "Undo" brings that back. */
  const filled = useRef(new Map<string, { range: Interval; was: Interval[] }>())
  // Hours stand there as two halves when this person has had a half of them since last week, in all weeks alike and until
  // the page is left. What the reader changes opens more of them. What comes from elsewhere does not: it would move the
  // rows under a finger, and is drawn to scale. What somebody has opened or closed by hand stays that way.
  const lastWeek = midnight(addDaysYmd(monday, -7)).getTime()
  const halvesIn = (list: Interval[]) =>
    halfHours(
      list.filter(({ end }) => end > lastWeek),
      tz
    )
  const [halves, setHalves] = useState<number[]>()
  if (isReady && !halves) setHalves(halvesIn(slots))
  const [turned, setTurned] = useState<Record<number, boolean>>({})
  const isOpen = (hour: number) =>
    turned[hour] ?? halves?.includes(hour) ?? false
  const open = Array.from({ length: 24 }, (_, hour) => hour).filter(isOpen)

  const edit = (next: FreeTimeChange, onLost?: () => void) => {
    for (const [cell, { range }] of filled.current)
      if ([...next.add, ...next.remove].some((time) => overlaps(time, range)))
        filled.current.delete(cell)
    lastHeight.current = note.current?.offsetHeight ?? 0
    setNoteHeight(lastHeight.current)
    change(next, onLost)
  }

  const rangeOfWeek = ([monday]: string[]) => ({
    start: midnight(monday).getTime(),
    end: midnight(addDaysYmd(monday, 7)).getTime(),
  })
  const weekAsked = weeks.find(({ days }) => days[0] === asked)
  const isEnough = (list: Interval[]) =>
    list.some((slot) =>
      overlaps(
        slot,
        weekAsked
          ? rangeOfWeek(weekAsked.days)
          : { start: now, end: now + FREE_DAYS_AHEAD * DAY }
      )
    )
  const isFilled = isEnough(slots)
  useEffect(() => {
    if (isReady) onFilled?.(isFilled)
  }, [isReady, isFilled, onFilled])
  /** The sheet may show somebody else when "Undo" is pressed. Then the effect above is gone, and this is the last list. */
  const known = useRef(slots)
  useEffect(() => {
    known.current = slots
  })
  const { putBack, isPuttingBack } = usePutBack(person, () => {
    if (isFilled) onFilled?.(true)
  })

  /**
   * `undo`: the words of a message with "Undo", for what no second press takes back. It stays while they mark on, and takes
   * back only this change. `before`: what it goes back to, if that is not what is there now.
   */
  const save = (
    next: FreeTimeChange,
    {
      on,
      undo,
      before = slots,
    }: {
      /** Days that change. */
      on: string[]
      undo?: string
      before?: Interval[]
    }
  ) => {
    const after = applyChange(slots, next)
    const { gone, come } = blocksToWrite(slots, after)
    if (gone.length + come.length === 0) return
    const had = halvesIn(slots)
    const more = halvesIn(after).filter((hour) => !had.includes(hour))
    if (more.length > 0) setHalves((halves = []) => [...halves, ...more])
    const back = wayBack(before, after)
    const closeUndo =
      undo &&
      notify.undo(undo, () => {
        edit(back)
        onFilled?.(isEnough(applyChange(known.current, back)))
      })
    // Else "Marked" would stand there beside "Couldn't save".
    edit(next, closeUndo || undefined)
    setMessage(
      // A message with "Undo" is read out by itself.
      on.length > 1
        ? ""
        : t.spoken.now({
            day: dayOfYmd(on[0]),
            times: freeOnDay(after, on[0], tz).map((time) => clockOf(time, tz)),
          })
    )
  }
  const add = (times: Interval[], undo: string) =>
    save({ add: times, remove: [] }, { on: days, undo })

  const name = person?.name ?? null
  const mark = (cells: BoardCell[], on: boolean) => {
    const ranges = cells.map(({ range }) => range)
    const next = on ? { add: ranges, remove: [] } : { add: [], remove: ranges }
    const marked = [...new Set(cells.map(({ ymd }) => ymd))]
    const [{ ymd, row, range, state }] = cells
    // One hour that was free in parts: a stroke that came back to where it began.
    if (cells.length > 1 || (row.kind === "hour" && state === "some"))
      return save(next, {
        on: marked,
        undo: t.done.days({ days: marked.map(dayOfYmd), name }),
      })
    const cell = `${ymd} ${row.kind} ${row.from}`
    const what = { day: dayOfYmd(ymd), part: row.part as DayPart | "all", name }
    const was = filled.current.get(cell)?.was
    if (state === "some") {
      save(next, { on: marked, undo: t.done.marked(what) })
      filled.current.set(cell, { range, was: within(slots, [range]) })
    } else if (was)
      save(next, {
        on: marked,
        undo: t.done.cleared(what),
        before: mergeIntervals([...subtractIntervals(slots, [range]), ...was]),
      })
    else save(next, { on: marked })
  }

  const isNew = (times: Interval[]) =>
    times.some(({ start, end }) => !coversRange(slots, start, end))
  const span = (ymds: string[]) => ({
    first: dayOfYmd(ymds[0]),
    last: dayOfYmd(ymds[6]),
  })
  const evenings = weekdayEvenings(days, tz, now)
  const last = weekBefore(slots, days, tz, now)
  // On the week after next, "next week" would be read as the one behind it.
  const isJustBefore = last?.days[0] === addDaysYmd(days[0], -7) && n < 2
  const sameAs = last && { n, before: isJustBefore ? null : span(last.days) }
  const ahead = slotsOn(slots, days, tz).filter(({ end }) => end > now)
  const empty = emptyWeeksAfter(slots, week, weeks, tz, now)
  // The button stays when it is done: another one must not take its place under the finger.
  const [offered, setOffered] = useState(0)
  if (empty.length > 0 && empty.length !== offered) setOffered(empty.length)
  // So does a row for other hours when its last time goes, until the page is left.
  const [seen, setSeen] = useState<Interval[]>([])
  if (slots.some(({ start, end }) => !coversRange(seen, start, end)))
    setSeen(mergeIntervals([...seen, ...slots]))
  const rows = rowsOf(seen, days, FREE_HOURS, tz, open)

  const show = (to: number) => {
    const next = weeks.find(({ n }) => n === to)!
    setFirst(next.days[0])
    onWeek?.(next.days[0])
    setOffered(0)
    setMessage(`${t.week(to)}, ${texts.dates.span(span(next.days))}`)
  }
  /** From the end of one week to the beginning of the next. */
  const goOn = () => {
    show(n + 1)
    const choices = top.current?.querySelectorAll<HTMLElement>("[aria-pressed]")
    choices?.[weeks.indexOf(week) + 1]?.focus({ preventScroll: true })
    top.current?.scrollIntoView()
  }

  if (error && !isReady)
    return isRefusal(error) ? (
      <p role="alert" className="text-pretty">
        {problemMessage(error, texts.shared.state.notLoaded({ what: t.what }))}
      </p>
    ) : (
      <RegionError what={t.what} onRetry={() => void refetch()} />
    )

  return (
    <div>
      {person ? (
        <p className="mb-2 min-h-5 text-sm font-medium text-pretty wrap-anywhere">
          {isReady && (
            <WhoSaid
              help={help}
              name={person.name}
              hasTimes={slots.some(({ end }) => end > now)}
              emptyWeek={
                slots.some((slot) => overlaps(slot, rangeOfWeek(days)))
                  ? null
                  : { n, week: span(days) }
              }
              isSaving={isSaving}
            />
          )}
        </p>
      ) : (
        <div
          ref={note}
          tabIndex={-1}
          className="grid outline-none"
          style={{ minHeight: noteHeight }}
        >
          {help ? (
            <div
              className="pb-5 empty:hidden"
              onClick={() => setNoteHeight(undefined)}
            >
              <HelpedNote
                help={help}
                onAgreed={() => setMessage(t.saved)}
                onPutBack={() => void putBack()}
                isPuttingBack={isPuttingBack}
                isSaving={isSaving}
              />
            </div>
          ) : (
            isPlaceEmpty && (
              <p className="mb-5 content-center rounded-xl bg-muted p-4 font-semibold text-pretty">
                {t.helped.changed}
              </p>
            )
          )}
        </div>
      )}
      <p id={`${id}-how`} className="text-sm text-pretty text-muted-foreground">
        {t.how({ isTouch })}
        <span className="sr-only"> {t.howByKeyboard}</span>
        <TimeZoneNote timeZone={tz} now={now} />
      </p>
      <LiveRegion message={message} />

      <div className="@container">
        <div
          ref={top}
          className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-3"
        >
          <WeekSwitch
            label={t.which}
            weeks={weeks.map((week) => ({
              ...week,
              tick:
                slotsOn(slots, week.days, tz).length > 0
                  ? t.filledIn
                  : undefined,
            }))}
            shown={n}
            onShow={show}
          />
          <div className="flex flex-wrap gap-1.5 max-sm:*:px-2.5">
            {evenings.length > 0 && (
              <PendingButton
                variant="outline"
                size="sm"
                // Here from the start, so that the board does not move once it is loaded.
                blocked={!isReady || !isNew(evenings)}
                onClick={() => add(evenings, t.done.weekdayEvenings({ name }))}
              >
                {t.weekdayEvenings}
              </PendingButton>
            )}
            {sameAs && last.times.length > 0 && (
              <PendingButton
                variant="outline"
                size="sm"
                blocked={!isNew(last.times)}
                onClick={() =>
                  add(last.times, t.done.sameAs({ ...sameAs, name }))
                }
              >
                {t.sameAs(sameAs)}
              </PendingButton>
            )}
          </div>
        </div>

        <h3 id={`${id}-week`} className="sr-only">
          {t.week(n)}, {texts.dates.span(span(days))}
        </h3>
        <HourBoard
          key={days[0]}
          aria-labelledby={`${id}-week`}
          aria-describedby={`${id}-how`}
          rows={rows}
          days={days}
          slots={slots}
          now={now}
          timeZone={tz}
          isReady={isReady}
          corner={<Saved status={status} />}
          onMark={mark}
          onDay={(ymd) =>
            setDialog((last) => ({
              id: (last?.id ?? 0) + 1,
              ymd,
              week: days,
              times: freeOnDay(slots, ymd, tz).filter(({ end }) => end > now),
              open: true,
            }))
          }
          onHalves={(hour) => setTurned({ ...turned, [hour]: !isOpen(hour) })}
        />
        {/* With very large text the columns have no room for the times on the blocks. */}
        <p
          aria-hidden="true"
          className="mt-3 hidden flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground empty:hidden @max-[14rem]:flex"
        >
          {days
            .map((ymd) => ({ ymd, times: freeOnDay(slots, ymd, tz) }))
            .filter(({ times }) => times.length > 0)
            .map(({ ymd, times }) => (
              <span key={ymd}>
                {texts.dates.weekday(dayOfYmd(ymd))}
                {"\u00a0"}
                {times.map((time) => hoursText(time, tz)).join(", ")}
              </span>
            ))}
        </p>

        <div className="mt-3 flex flex-wrap justify-between gap-1.5">
          <span className="flex flex-wrap gap-1.5">
            {isReady && offered > 0 && (
              <PendingButton
                variant="outline"
                size="sm"
                blocked={
                  empty.length === 0 || slotsOn(slots, days, tz).length === 0
                }
                onClick={() =>
                  add(
                    copiesFor(slots, week, empty, tz),
                    t.done.copied({
                      weeks: empty.map(({ days }) => span(days)),
                      name,
                    })
                  )
                }
              >
                {t.copyTo({ weeks: offered })}
              </PendingButton>
            )}
            {week !== weeks.at(-1) && (
              <Button variant="outline" size="sm" onClick={goOn}>
                {t.goOn(n)}
              </Button>
            )}
          </span>
          <PendingButton
            ref={end}
            variant="ghost"
            size="sm"
            className="-ml-3 forced-colors:ml-0"
            blocked={ahead.length === 0}
            onClick={() =>
              save(
                { add: [], remove: ahead },
                {
                  on: days,
                  undo: t.done.week({ n, week: span(days), name }),
                }
              )
            }
          >
            {texts.common.clear}
          </PendingButton>
        </div>
      </div>
      {/* Down here, where it moves no cell when the first tap brings it. */}
      {person && help && (
        <PendingButton
          variant="ghost"
          size="sm"
          className="mt-1 -ml-3 forced-colors:ml-0"
          pending={isPuttingBack}
          blocked={isSaving}
          onClick={() => void putBack()}
        >
          {t.fill.putBack}
        </PendingButton>
      )}

      {dialog && (
        <Suspense>
          <DayTimesDialog
            key={dialog.id}
            open={dialog.open}
            onOpenChange={(open) => setDialog({ ...dialog, open })}
            ymd={dialog.ymd}
            week={dialog.week}
            times={dialog.times}
            timeZone={tz}
            onSave={([own, ...others]) => {
              const on = [own, ...others].map(({ ymd }) => ymd).sort()
              save(
                {
                  // Only the hours that differ: the others may be those of an admin, and stay in the note as such.
                  remove: subtractIntervals(dialog.times, own.times),
                  add: [
                    ...subtractIntervals(own.times, dialog.times),
                    ...others.flatMap(({ times }) => times),
                  ],
                },
                others.length > 0
                  ? { on, undo: t.done.saved({ days: on.map(dayOfYmd), name }) }
                  : { on }
              )
            }}
          />
        </Suspense>
      )}
    </div>
  )
}

/**
 * In the corner beside the days, which stays in sight. It takes no part in how wide the hours are. While they mark on,
 * the word stays: it would flicker with every tap.
 */
function Saved({ status }: { status: "idle" | "saving" | "saved" }) {
  const t = useTexts().freeTime
  const isSlow = useDelayedPending(status === "saving")
  const [known, setKnown] = useState(status)
  if (status !== "saving" && known !== status) setKnown(status)
  return (
    <span
      aria-hidden="true"
      className="flex w-0 min-w-full items-center gap-0.5 text-[length:min(0.75rem,3.4cqi)] leading-[1.1] font-medium whitespace-nowrap text-muted-foreground @max-[14rem]:w-auto @max-[14rem]:text-xs @xl:text-sm *:[svg]:size-3 *:[svg]:shrink-0"
    >
      {isSlow ? (
        <Loader2 className="animate-spin" />
      ) : (
        known === "saved" && (
          <>
            <Check strokeWidth={3} /> {t.saved}
          </>
        )
      )}
    </span>
  )
}

/**
 * Whose word somebody else's free time is. Until a change is saved nobody knows that of what is on the board, so the
 * line stays as it was.
 */
function WhoSaid({
  help,
  name,
  hasTimes,
  emptyWeek,
  isSaving,
}: {
  help: FreeTimeHelpDto | null
  name: string
  hasTimes: boolean
  /** The week on show, if nothing is marked in it. */
  emptyWeek: { n: number; week: { first: Day; last: Day } } | null
  isSaving: boolean
}) {
  const t = useTexts()
  const words = t.freeTime.fill
  const line = help
    ? words.byOther({
        by: help.by.map((writer) => writerName(t, writer)),
        changed: help.removed.length > 0,
      })
    : !hasTimes
      ? words.nobodyYet
      : emptyWeek
        ? words.notThatWeek({ name, ...emptyWeek })
        : words.byThem({ name })
  const [known, setKnown] = useState(line)
  if (!isSaving && known !== line) setKnown(line)
  return isSaving ? known : line
}

/** Only for people whose device is in another time zone than the club. */
function TimeZoneNote({ timeZone, now }: { timeZone: string; now: number }) {
  const t = useTexts()
  // Offsets, not names: the same zone is called Asia/Saigon on some devices.
  if (zoneOffsetMinutes(now, timeZone) === -new Date(now).getTimezoneOffset())
    return null
  const zone =
    timeZone === "Asia/Ho_Chi_Minh" ? null : timeZone.replace(/_/g, " ")
  const { offset } = describeZone(t, timeZone)
  return ` ${t.freeTime.zone({ zone, offset })}`
}
