import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useRef,
  useState,
} from "react"

import { type Spot, spotOf } from "@/components/shared/hour-spot"
import { beginsPart, type HourRow, isMarkedWith } from "@/lib/hour-rows"
import { dayOfYmd } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

type Step = readonly [down: number, right: number]
const ARROWS: Record<string, Step> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}
const DAYS = "days"
const idOf = ({ kind, from }: HourRow) => `${kind}-${from}`

const ROW = "col-span-full grid grid-cols-subgrid"

/** What HourGrid hands over for each cell, for HourCell. */
export interface GridCell {
  row: HourRow
  ymd: string
  spot: Spot
  isOpen: boolean
  isTabStop: boolean
}

/** Shift with an arrow marks from the cell where Shift was pressed to this one, and less again on the way back. */
export interface Stretch {
  /** On every step. Nothing is saved yet. */
  show: (from: Spot, to: Spot) => void
  /** Shift was let go. */
  save: (from: Spot, to: Spot) => void
  /** Escape. */
  drop: () => void
}

/**
 * The frame of every week by the hour: days across, hours down, the days always in sight. It is one tab stop with the
 * keys of a grid: arrows, Home and End, Page Up and Page Down from one part of the day to the next. `children` draws one
 * cell with HourCell. Its place has to be an `@container`: in a very narrow one, as with large text on a phone, the hours
 * stand above their cells instead of beside them.
 */
export function HourGrid({
  rows,
  days,
  today,
  hourLabel,
  partNames,
  corner,
  begin,
  isOpen,
  onDay,
  stretch,
  children,
  className,
  ...props
}: Omit<
  ComponentProps<"div">,
  "children" | "role" | "onKeyDown" | "onKeyUp" | "onFocus" | "onBlur"
> & {
  /** `rowsOf` with headings, `hoursOf` without. */
  rows: HourRow[]
  /** Monday to Sunday. */
  days: string[]
  today: string
  /** Heads the column of the hours, only spoken. */
  hourLabel: string
  /** For rows with headings. */
  partNames?: Partial<Record<HourRow["part"], string>>
  /** Beside the days, where it is always in sight. */
  corner?: ReactNode
  /** Where the keyboard comes in. Left out: where it was last, at first the first open cell. */
  begin?: { ymd: string; hour: number } | null
  /** Whether a cell can be pressed. The keys pass all others. */
  isOpen: (spot: Spot) => boolean
  /** Makes a button of every day that is not over. */
  onDay?: (ymd: string) => void
  stretch?: Stretch
  children: (cell: GridCell) => ReactNode
}) {
  const { freeTime: t, dates } = useTexts()
  const [last, setLast] = useState<{
    id: string
    ymd: string
    isInside: boolean
  } | null>(null)
  const stretched = useRef<{ from: Spot; to: Spot } | null>(null)

  const ids = [DAYS, ...rows.map(idOf)]
  const canPress = (spot: Spot) =>
    spot.row === 0
      ? onDay !== undefined && days[spot.col] >= today
      : isOpen(spot)
  const seek = (
    { row, col }: Spot,
    [down, right]: Step,
    fits: (row: number) => boolean = () => true
  ): Spot | null => {
    for (
      let r = row + down, c = col + right;
      r >= 0 && r < ids.length && c >= 0 && c < days.length;
      r += down, c += right
    )
      if (fits(r) && canPress({ row: r, col: c })) return { row: r, col: c }
    return null
  }

  const find = (id: string, ymd: string): Spot | null => {
    const spot = { row: ids.indexOf(id), col: days.indexOf(ymd) }
    return spot.row >= 0 && spot.col >= 0 && canPress(spot) ? spot : null
  }
  const lastSpot = last && find(last.id, last.ymd)
  const tabStop =
    (last?.isInside && lastSpot) ||
    (begin && find(`hour-${begin.hour}`, begin.ymd)) ||
    lastSpot ||
    [...ids.keys()]
      .slice(1)
      .concat(0)
      .reduce<Spot | null>(
        (found, row) => found ?? seek({ row, col: -1 }, [0, 1]),
        null
      )
  const isTabStop = ({ row, col }: Spot) =>
    tabStop?.row === row && tabStop.col === col

  /** undefined: none of the grid's keys. null: nothing there. */
  const goTo = (from: Spot, key: string, fits?: (row: number) => boolean) => {
    const isPart = (row: number) => row === 0 || beginsPart(rows, row - 1)
    switch (key) {
      case "Home":
        return seek({ ...from, col: -1 }, [0, 1])
      case "End":
        return seek({ ...from, col: days.length }, [0, -1])
      case "PageUp":
        return seek(from, [-1, 0], isPart)
      case "PageDown":
        return seek(from, [1, 0], isPart)
      default:
        return ARROWS[key] && seek(from, ARROWS[key], fits)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && stretched.current) {
      // Not for the sheet around it.
      event.stopPropagation()
      stretched.current = null
      stretch?.drop()
      return
    }
    const from = spotOf(event.target)
    if (!from) return
    const first =
      stretch && event.shiftKey && event.key in ARROWS && from.row > 0
        ? rows[from.row - 1]
        : null
    const to = goTo(
      from,
      event.key,
      first ? (row) => row > 0 && isMarkedWith(first, rows[row - 1]) : undefined
    )
    if (to === undefined) return
    event.preventDefault()
    if (!to) return
    if (first) {
      stretched.current = { from: stretched.current?.from ?? from, to }
      stretch?.show(stretched.current.from, to)
    }
    event.currentTarget
      .querySelector<HTMLElement>(`[data-spot="${to.row}-${to.col}"]`)
      ?.focus()
  }
  const letGo = () => {
    const done = stretched.current
    stretched.current = null
    if (done) stretch?.save(done.from, done.to)
  }

  return (
    <div
      {...props}
      role="grid"
      onKeyDown={onKeyDown}
      onKeyUp={(event) => event.key === "Shift" && letGo()}
      onFocus={(event) => {
        const spot = spotOf(event.target)
        if (spot)
          setLast({ id: ids[spot.row], ymd: days[spot.col], isInside: true })
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        letGo()
        setLast((was) => was && { ...was, isInside: false })
      }}
      className={cn(
        "relative grid grid-cols-[max-content_repeat(7,minmax(0,1fr))] select-none [--hour:1.625rem] [--part:2.125rem] [-webkit-touch-callout:none] @max-[14rem]:grid-cols-[repeat(7,minmax(0,1fr))] pointer-coarse:[--hour:2rem] pointer-coarse:[--part:2.75rem]",
        className
      )}
    >
      <div
        role="row"
        className={cn(
          ROW,
          "sticky top-0 z-10 mb-0.5 bg-background",
          // The browser counts from inside the padding of a sheet.
          "in-[[data-slot$=-content]]:-top-1 in-[[data-slot$=-content]]:bg-popover"
        )}
      >
        <span
          role="columnheader"
          className={cn(
            "flex items-center pr-1 @max-[14rem]:col-span-full @max-[14rem]:min-h-5",
            !corner && "@max-[14rem]:hidden"
          )}
        >
          <span className="sr-only">{hourLabel}</span>
          {corner}
        </span>
        {days.map((ymd, col) => {
          const spot = { row: 0, col }
          const date = { day: dayOfYmd(ymd), isToday: ymd === today }
          const look = cn(
            "flex h-11 w-full flex-col items-center justify-center gap-0.5 rounded-lg",
            ymd < today && "text-muted-foreground",
            ymd === today && "text-ink-text"
          )
          const words = (
            <>
              <span className="text-[length:min(0.75rem,3.9cqi)] leading-none @max-[14rem]:text-[length:min(0.75rem,5cqi)]">
                {t.columnDay(date)}
              </span>
              <span className="font-poster text-xl leading-[1.15] @max-[14rem]:text-[length:min(1.25rem,7.5cqi)]">
                {date.day.day}
              </span>
            </>
          )
          return canPress(spot) ? (
            <div key={ymd} role="columnheader">
              <button
                type="button"
                data-spot={`0-${col}`}
                tabIndex={isTabStop(spot) ? 0 : -1}
                aria-label={t.spoken.day(date)}
                onClick={() => onDay?.(ymd)}
                className={cn(
                  look,
                  "transition-colors duration-(--duration-fast) hover:bg-muted"
                )}
              >
                {words}
              </button>
            </div>
          ) : (
            <div key={ymd} role="columnheader" aria-label={dates.day(date.day)}>
              <span className={look}>{words}</span>
            </div>
          )
        })}
      </div>

      {rows.map((row, i) => (
        <div
          key={idOf(row)}
          role="row"
          className={cn(
            ROW,
            i > 0 &&
              (beginsPart(rows, i) || row.from > rows[i - 1].to) &&
              (partNames ? "mt-2" : "mt-1")
          )}
        >
          <RowLabel row={row} name={partNames?.[row.part]} />
          {days.map((ymd, col) => {
            const spot = { row: i + 1, col }
            return (
              <div
                key={ymd}
                role="gridcell"
                className={row.kind === "hour" ? "h-(--hour)" : "h-(--part)"}
              >
                {children({
                  row,
                  ymd,
                  spot,
                  isOpen: isOpen(spot),
                  isTabStop: isTabStop(spot),
                })}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function RowLabel({ row, name }: { row: HourRow; name?: string }) {
  const isHeading = row.kind !== "hour"
  return (
    <span
      role="rowheader"
      className={cn(
        "flex flex-col justify-center pr-2 text-xs leading-[1.15] whitespace-nowrap text-muted-foreground @max-[14rem]:col-span-full @max-[14rem]:flex-row @max-[14rem]:items-baseline @max-[14rem]:justify-start @max-[14rem]:gap-1.5 @max-[14rem]:pt-1 @xl:min-w-22",
        isHeading &&
          "@xl:flex-row @xl:items-baseline @xl:justify-start @xl:gap-1.5 @xl:self-center"
      )}
    >
      {isHeading && (
        <span className="font-semibold text-foreground @xl:text-sm">
          {name}
        </span>
      )}{" "}
      {row.kind !== "all" && (
        <span>
          {row.from}–{row.to}
        </span>
      )}
    </span>
  )
}

/**
 * One cell: a button while it is open. Its border is the gap to the next one, so that a finger never lands between two,
 * and in high contrast mode it is the line around it.
 */
export function HourCell({
  cell: { row, spot, isOpen, isTabStop },
  className,
  ...props
}: ComponentProps<"button"> & { cell: GridCell }) {
  const look =
    "relative grid size-full place-items-center rounded-[4px] border border-transparent bg-clip-padding"
  if (!isOpen)
    return (
      <span
        className={cn(
          look,
          "bg-muted/40 forced-colors:border-[GrayText]",
          className
        )}
      >
        {props.children}
      </span>
    )
  return (
    <button
      type="button"
      data-spot={`${spot.row}-${spot.col}`}
      tabIndex={isTabStop ? 0 : -1}
      {...props}
      className={cn(
        look,
        // A light line inside the ring: else it is dark on dark where something is marked.
        "after:absolute after:inset-px after:rounded-[2px] after:border-background focus-visible:after:border-2",
        // Not under the days, and not under what stands at the lower edge of a page.
        "scroll-mt-14 scroll-mb-20 -outline-offset-1 transition-colors duration-(--duration-fast) focus-visible:z-5",
        row.kind === "hour"
          ? "bg-muted hover:bg-foreground/15"
          : "bg-[color-mix(in_oklab,var(--muted),var(--muted-foreground)_11%)] hover:bg-foreground/22",
        className
      )}
    />
  )
}
