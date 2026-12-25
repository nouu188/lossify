import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { Button } from "@/components/ui/button"
import type { Cover } from "@/contracts/api"
import { addDaysYmd } from "@/contracts/logic"
import {
  addMonthsYmd,
  dayOfYmd,
  monthOf,
  placeInWeek,
  WEEKDAYS,
} from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** What a day has already. */
export interface DayMark {
  /** The day as a voice says it, with what it has: "Sat 26 Dec, 1 rehearsal". */
  said: string
  /** The day of the show. The others are a tint. */
  cover?: Cover
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i)
/** Room for a finger on a phone, and for the number when the text is very large. */
const ROW = "[--row:max(36px,2em)] pointer-coarse:[--row:max(44px,2em)]"
/** One of the days or months, on the button that is as large as its place. */
const MARK =
  "grid place-items-center group-focus-visible/one:outline-2 group-focus-visible/one:outline-offset-1 group-focus-visible/one:outline-ring"
/** Round as long as the column has the room, and as wide as the column otherwise. */
const DAY = "aspect-square w-full max-w-[calc(var(--row)-4px)]"
const PLAIN = "group-hover/one:bg-muted"
const CHOSEN = "bg-primary font-semibold text-primary-foreground"
const NOW = "font-semibold underline underline-offset-4"

/** Where the keys of a calendar lead. */
const goTo = (day: string, key: string, shift: boolean): string | null => {
  switch (key) {
    case "ArrowLeft":
      return addDaysYmd(day, -1)
    case "ArrowRight":
      return addDaysYmd(day, 1)
    case "ArrowUp":
      return addDaysYmd(day, -7)
    case "ArrowDown":
      return addDaysYmd(day, 7)
    case "Home":
      return addDaysYmd(day, -placeInWeek(day))
    case "End":
      return addDaysYmd(day, 6 - placeInWeek(day))
    case "PageUp":
      return addMonthsYmd(day, shift ? -12 : -1)
    case "PageDown":
      return addMonthsYmd(day, shift ? 12 : 1)
    default:
      return null
  }
}

/** The same among the twelve months, three to a row. */
const MONTH_KEYS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -3,
  ArrowDown: 3,
  PageUp: -12,
  PageDown: 12,
}

/**
 * A month to choose a day from, in the look of the month beside the rehearsals. The name of the month opens the twelve
 * months of the year in the same place, for a day that is far away. The day that the keyboard is on is its only tab
 * stop.
 */
export function MonthPicker({
  chosen,
  today,
  marks,
  legend,
  isSteady,
  onPick,
}: {
  chosen: string | null
  today: string
  marks?: Map<string, DayMark>
  /** What the marks mean. */
  legend?: ReactNode
  /** It hangs on its lower edge: always room for six weeks, or the arrows would move from month to month. */
  isSteady: boolean
  onPick: (ymd: string) => void
}) {
  const { dates, fields } = useTexts()
  const titleId = useId()
  const box = useRef<HTMLDivElement>(null)
  const [day, setDay] = useState(chosen ?? today)
  const [isYear, setIsYear] = useState(false)
  // While somebody types a date, the calendar follows.
  const [followed, setFollowed] = useState(chosen)
  if (chosen !== followed) {
    setFollowed(chosen)
    if (chosen) {
      setDay(chosen)
      setIsYear(false)
    }
  }
  /** The focus goes along to the next day or month. */
  const focusOne = useRef(false)
  useLayoutEffect(() => {
    if (focusOne.current)
      box.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
    focusOne.current = false
  }, [day, isYear])
  const month = monthOf(day)
  const weeks = Math.ceil((month.offset + month.days.length) / 7)
  const isFocused = (event: { currentTarget: Element }) =>
    event.currentTarget === document.activeElement
  const step = isYear ? 12 : 1

  const onKeyDown = (event: KeyboardEvent) => {
    const months = MONTH_KEYS[event.key]
    const next = !isYear
      ? goTo(day, event.key, event.shiftKey)
      : months && addMonthsYmd(day, months)
    if (!next) return
    event.preventDefault()
    focusOne.current = true
    setDay(next)
  }

  return (
    <div className={cn("grid content-start", ROW)}>
      {/* The arrows stay where they are, in every month. With very large text they have a line of their own. */}
      <div className="flex flex-wrap items-center justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={isYear}
          className="mr-auto gap-0.5 pr-1 pl-2 text-base"
          onClick={(event) => {
            focusOne.current = isFocused(event)
            setIsYear(!isYear)
          }}
        >
          <span id={titleId} aria-live="polite">
            {isYear ? month.id.slice(0, 4) : dates.monthAndYear(dayOfYmd(day))}
          </span>
          <span className="sr-only">, {fields.chooseMonth}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn("opacity-50", isYear && "rotate-180")}
          />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("px-1.5", today.startsWith(month.id) && "invisible")}
          onClick={(event) => {
            // The button is gone when today is in sight.
            focusOne.current = isFocused(event)
            setDay(today)
            setIsYear(false)
          }}
        >
          {fields.today}
        </Button>
        <span className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={isYear ? fields.previousYear : fields.previousMonth}
            onClick={() => setDay(addMonthsYmd(day, -step))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={isYear ? fields.nextYear : fields.nextMonth}
            onClick={() => setDay(addMonthsYmd(day, step))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </span>
      </div>
      <div ref={box} className="relative" onKeyDown={onKeyDown}>
        {isYear && (
          <div
            role="group"
            aria-labelledby={titleId}
            className="absolute inset-0 grid grid-cols-3"
          >
            {MONTHS.map((i) => {
              const ymd = addMonthsYmd(day, i + 1 - Number(day.slice(5, 7)))
              const id = ymd.slice(0, 7)
              return (
                <button
                  key={i}
                  type="button"
                  tabIndex={ymd === day ? 0 : -1}
                  aria-label={dates.monthAndYear(dayOfYmd(ymd))}
                  aria-pressed={chosen?.startsWith(id) ?? false}
                  aria-current={today.startsWith(id) ? "date" : undefined}
                  onClick={(event) => {
                    focusOne.current = isFocused(event)
                    setDay(ymd)
                    setIsYear(false)
                  }}
                  className="group/one grid items-center p-0.5 outline-none"
                >
                  <span
                    className={cn(
                      MARK,
                      "min-h-8 rounded-full",
                      id < today.slice(0, 7) && "text-muted-foreground",
                      today.startsWith(id) && NOW,
                      chosen?.startsWith(id) ? CHOSEN : PLAIN
                    )}
                  >
                    <span className="block first-letter:uppercase">
                      {dates.month(dayOfYmd(ymd))}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <div
          role="grid"
          aria-labelledby={titleId}
          // Its place stays, so that nothing moves.
          className={cn(isYear && "invisible")}
        >
          <div role="row" className="grid grid-cols-7 text-xs">
            {WEEKDAYS.map((weekday) => (
              <span
                key={weekday}
                role="columnheader"
                aria-label={dates.weekdayFull(weekday)}
                className="grid h-8 place-items-center text-muted-foreground"
              >
                {dates.weekdayNarrow(weekday)}
              </span>
            ))}
          </div>
          {Array.from({ length: weeks }, (_, week) => (
            <div key={week} role="row" className="grid h-(--row) grid-cols-7">
              {WEEKDAYS.map((weekday, column) => {
                const ymd = month.days[week * 7 + column - month.offset]
                if (!ymd) return <span key={weekday} role="gridcell" />
                const date = dayOfYmd(ymd)
                const mark = marks?.get(ymd)
                const isChosen = ymd === chosen
                return (
                  <button
                    key={ymd}
                    type="button"
                    role="gridcell"
                    tabIndex={ymd === day ? 0 : -1}
                    aria-label={mark?.said ?? dates.dayAndYear(date)}
                    aria-selected={isChosen}
                    aria-current={ymd === today ? "date" : undefined}
                    onClick={() => onPick(ymd)}
                    className="group/one grid place-items-center outline-none"
                  >
                    {mark?.cover ? (
                      <span
                        className={cn(
                          MARK,
                          DAY,
                          "rounded-cover group-hover/one:opacity-80",
                          isChosen &&
                            "ring-2 ring-primary ring-offset-2 ring-offset-background group-focus-visible/one:outline-offset-5"
                        )}
                      >
                        <CoverThumb cover={mark.cover} className="size-full" />
                      </span>
                    ) : (
                      <span
                        className={cn(
                          MARK,
                          DAY,
                          "rounded-full",
                          ymd < today && "text-muted-foreground",
                          ymd === today && NOW,
                          isChosen
                            ? CHOSEN
                            : mark
                              ? "ink-mark font-semibold text-ink-text group-hover/one:opacity-80"
                              : PLAIN
                        )}
                      >
                        {date.day}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {legend && (
        // As wide as the month, never wider.
        <ul className="flex w-0 min-w-full flex-wrap gap-x-3 gap-y-1.5 px-2 pt-2.5 pb-1 text-muted-foreground">
          {legend}
        </ul>
      )}
      {isSteady && (
        <div style={{ height: `calc(${6 - weeks} * var(--row))` }} />
      )}
    </div>
  )
}
