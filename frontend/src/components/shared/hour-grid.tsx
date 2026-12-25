import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { ChevronDown } from "lucide-react"

import { type Spot, spotOf } from "@/components/shared/hour-spot"
import {
  beginsPart,
  hourName,
  type HourRow,
  isHalf,
  isHour,
  isMarkedWith,
} from "@/lib/hour-rows"
import { dayOfYmd } from "@/lib/month-grid"
import { moves, TIMING } from "@/lib/slide-into-place"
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
/** Noon keeps its cells when its hour is opened, and every hour does. */
const idOf = (row: HourRow) => `${isHour(row) ? "hour" : row.kind}-${row.from}`
/** The place of the hour itself, at the left of Monday. */
const HOUR = -1

const ROW = "col-span-full grid grid-cols-subgrid"

/** What HourGrid hands over for each cell, for HourCell. */
export interface GridCell {
  row: HourRow
  ymd: string
  spot: Spot
  isOpen: boolean
  isTabStop: boolean
  /** Opens the two halves of its hour. */
  openHalves: () => void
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
 * keys of a grid: arrows, Home and End, Page Up and Page Down from one part of the day to the next. With `onHalves` every
 * hour at the left is a button that opens its two halves for the whole week. `children` draws one cell with HourCell. Its
 * place has to be an `@container`: in a very narrow one, as with large text on a phone, the hours stand above their cells
 * instead of beside them.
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
  onHalves,
  stretch,
  children,
  className,
  ref,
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
  /** Somebody opens the two halves of this hour, or closes them again. */
  onHalves?: (hour: number) => void
  stretch?: Stretch
  children: (cell: GridCell) => ReactNode
}) {
  const { freeTime: t, dates } = useTexts()
  const [last, setLast] = useState<{
    id: string
    /** undefined: at the hour itself. */
    ymd?: string
    isInside: boolean
  } | null>(null)
  const stretched = useRef<{ from: Spot; to: Spot } | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => grid.current!)

  const ids = [DAYS, ...rows.map(idOf)]
  const canPress = ({ row, col }: Spot): boolean =>
    row === 0
      ? onDay !== undefined && days[col] >= today
      : col === HOUR
        ? onHalves !== undefined &&
          isHour(rows[row - 1]) &&
          days.some((_, col) => isOpen({ row, col }))
        : isOpen({ row, col })
  const seek = (
    { row, col }: Spot,
    [down, right]: Step,
    fits: (spot: Spot) => boolean = () => true
  ): Spot | null => {
    for (
      let r = row + down, c = col + right;
      r >= 0 && r < ids.length && c >= HOUR && c < days.length;
      r += down, c += right
    ) {
      const spot = { row: r, col: c }
      if (fits(spot) && canPress(spot)) return spot
    }
    return null
  }

  const find = (row: number, ymd?: string): Spot | null => {
    const spot = { row, col: ymd ? days.indexOf(ymd) : HOUR }
    const isThere = row >= 0 && (!ymd || spot.col >= 0)
    return isThere && canPress(spot) ? spot : null
  }
  const lastSpot = last && find(ids.indexOf(last.id), last.ymd)
  const beginRow = rows.findIndex(
    (row) =>
      begin && isHour(row) && row.from <= begin.hour && begin.hour < row.to
  )
  const tabStop =
    (last?.isInside && lastSpot) ||
    (begin && beginRow >= 0 && find(beginRow + 1, begin.ymd)) ||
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
  const goTo = (from: Spot, key: string, fits?: (spot: Spot) => boolean) => {
    // Among the hours at the left a part begins with its first hour: its heading is nothing to press there.
    const isPart = ({ row, col }: Spot) =>
      row === 0 ||
      beginsPart(rows, row - 1) ||
      (col === HOUR && !isHour(rows[row - 2]))
    switch (key) {
      case "Home":
        return seek({ ...from, col: HOUR - 1 }, [0, 1])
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
      stretch &&
      event.shiftKey &&
      event.key in ARROWS &&
      from.row > 0 &&
      from.col !== HOUR
        ? rows[(stretched.current?.from ?? from).row - 1]
        : null
    const to = goTo(
      from,
      event.key,
      first
        ? ({ row, col }) =>
            row > 0 && col !== HOUR && isMarkedWith(first, rows[row - 1])
        : undefined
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

  /** Where an hour has just been opened or closed, until its rows are there. */
  const turned = useRef<{ hour: number; col: number; height: number }>(null)
  const turn = ({ row, col }: Spot) => {
    const hour = Math.floor(rows[row - 1].from)
    const [, ...drawn] = grid.current!.children as Iterable<HTMLElement>
    const height = drawn
      .filter((_, i) => isHour(rows[i]) && Math.floor(rows[i].from) === hour)
      .reduce((sum, { offsetHeight }) => sum + offsetHeight, 0)
    turned.current = { hour, col, height }
    onHalves?.(hour)
  }
  useLayoutEffect(() => {
    const at = turned.current
    turned.current = null
    if (!at || !grid.current) return
    const upper = rows.findIndex((row) => isHour(row) && row.from === at.hour)
    const [, ...drawn] = grid.current.children as Iterable<HTMLElement>
    // It was in the lower half, which is gone, or on one that is over.
    if (!grid.current.contains(document.activeElement))
      [drawn[upper], drawn[upper + 1]]
        .map((row) =>
          row?.querySelector<HTMLElement>(`[data-spot$="-${at.col}"]`)
        )
        .find(Boolean)
        ?.focus({ preventScroll: true })
    // The row that was pressed and everything above it stay where they are, and what is below starts from where it was. An
    // hour that is a part of its own, such as noon, is higher than another one.
    if (isHalf(rows[upper])) {
      const lower = drawn[upper + 1]
      lower.scrollIntoView({ block: "nearest" })
      grow(lower, at.height - drawn[upper].offsetHeight)
    } else grow(drawn[upper], at.height)
  })

  return (
    <div
      {...props}
      ref={grid}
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
            // Room for "20–20:30" from the start: no column moves sideways when an hour is opened.
            "flex min-w-14.25 items-center pr-1 @max-[14rem]:col-span-full @max-[14rem]:min-h-5",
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
            "relative",
            i > 0 &&
              (beginsPart(rows, i) || row.from > rows[i - 1].to) &&
              (partNames ? "mt-2" : "mt-1")
          )}
        >
          <RowLabel
            row={row}
            name={beginsPart(rows, i) ? partNames?.[row.part] : undefined}
            spot={{ row: i + 1, col: HOUR }}
            isTabStop={isTabStop({ row: i + 1, col: HOUR })}
            onHalves={
              canPress({ row: i + 1, col: HOUR })
                ? () => turn({ row: i + 1, col: HOUR })
                : undefined
            }
          />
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
                  openHalves: () => turn(spot),
                })}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** A row takes its place, from another height in px. What is below it moves along. */
function grow(row: HTMLElement, before: number) {
  if (!moves()) return
  const from = before / row.offsetHeight
  for (const cell of row.querySelectorAll<HTMLElement>(
    ':scope > :is([role="rowheader"], [role="gridcell"])'
  )) {
    const { offsetHeight: height } = cell
    // What stands in it must not lie over the row above meanwhile.
    const overflow = from < 1 ? "clip" : "visible"
    cell.animate(
      [from, 1].map((n) => ({ height: `${n * height}px`, overflow })),
      TIMING
    )
  }
}

/**
 * What a row is about, at its left. With `onHalves` it is a button: the hour opens its two halves, and each of them closes
 * them again.
 */
function RowLabel({
  row,
  name,
  spot,
  isTabStop,
  onHalves,
}: {
  row: HourRow
  name?: string
  spot: Spot
  isTabStop: boolean
  onHalves?: () => void
}) {
  const t = useTexts().freeTime
  const isClosed = onHalves && !isHalf(row)
  const hours =
    row.kind !== "all" && `${hourName(row.from)}–${hourName(row.to)}`
  const said = [name, hours].filter(Boolean).join(" ")
  const look = cn(
    "flex flex-col justify-center text-xs leading-[1.15] whitespace-nowrap text-muted-foreground @max-[14rem]:flex-row @max-[14rem]:items-baseline @max-[14rem]:justify-start @max-[14rem]:gap-1.5 @max-[14rem]:pt-1",
    name && "@xl:flex-row @xl:items-baseline @xl:justify-start @xl:gap-1.5"
  )
  const words = (
    <>
      {name && (
        <span className="font-semibold text-foreground @xl:text-sm">
          {name}
        </span>
      )}{" "}
      {hours && (
        <span>
          {hours}
          {isClosed && (
            <ChevronDown
              aria-hidden="true"
              strokeWidth={3}
              // Not `group-hover`, which is only for a mouse: on a phone the row that was tapped last keeps :hover.
              className="ml-0.5 inline size-2.5 opacity-0 [[role=row]:is(:hover,:focus-within)_&]:opacity-100"
            />
          )}
        </span>
      )}
    </>
  )
  const place = "@max-[14rem]:col-span-full @xl:min-w-22"
  if (!onHalves)
    return (
      <span
        role="rowheader"
        className={cn(look, place, "pr-2", name && "@xl:self-center")}
      >
        {words}
      </span>
    )
  return (
    <>
      <span
        role="rowheader"
        // Else a screen reader would say the name of the button in front of every cell.
        aria-label={said}
        className={cn("peer grid", place)}
      >
        <button
          type="button"
          data-spot={`${spot.row}-${spot.col}`}
          tabIndex={isTabStop ? 0 : -1}
          aria-label={t.spoken.halves(said)}
          aria-expanded={!isClosed}
          onClick={onHalves}
          className={cn(
            look,
            // In the middle of a button that is as high as the row, with both on one line of type.
            name && "@xl:flex-wrap @xl:content-center",
            // Two lines fit into the row of a mouse, which is lower.
            name && isHalf(row) && "@min-[14rem]:leading-none",
            // Nothing to press right beside Monday: a finger that slips off it must not move the rows.
            isClosed ? "mr-2.5" : "mr-1.5",
            "-ml-1.5 rounded-md pl-1.5 text-left -outline-offset-1 transition-colors duration-(--duration-fast) hover:bg-muted hover:text-foreground active:bg-muted"
          )}
        >
          {words}
        </button>
      </span>
      {/* Where the row will be cut. */}
      {isClosed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-3 col-start-2 -col-end-1 hidden border-t border-dashed border-foreground @min-[14rem]:[@media(hover:hover)]:peer-has-[button:hover]:block"
        />
      )}
    </>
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
  const look = cn(
    "relative grid size-full place-items-center rounded-[4px] border border-transparent bg-clip-padding",
    // The two halves of an hour stand closer together than two hours.
    isHalf(row) &&
      (row.from % 1 === 0
        ? "rounded-b-none border-b-0 @max-[14rem]:rounded-[4px] @max-[14rem]:border"
        : "rounded-t-none @max-[14rem]:rounded-[4px]")
  )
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
