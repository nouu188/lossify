import { type CSSProperties, type ReactNode, useRef, useState } from "react"
import { Check } from "lucide-react"

import {
  type GridCell,
  HourCell,
  HourGrid,
} from "@/components/shared/hour-grid"
import type { Spot } from "@/components/shared/hour-spot"
import {
  type Interval,
  mergeIntervals,
  overlaps,
  subtractIntervals,
  todayYmd,
} from "@/contracts/logic"
import {
  type HourRow,
  isHalf,
  isHour,
  isMarkedWith,
  openRange,
  rangeOf,
  stateOf,
} from "@/lib/hour-rows"
import { dayOfYmd } from "@/lib/month-grid"
import { cn } from "@/lib/utils"
import { clockOf } from "@/pages/availability/free-hours"
import { type Block, blocksOn } from "@/pages/availability/hour-blocks"
import { usePainting } from "@/pages/availability/use-painting"
import { useTexts } from "@/texts"

/** One of the cells that a press or a stroke is about. */
export interface BoardCell {
  ymd: string
  row: HourRow
  /** What of it is ahead. */
  range: Interval
  state: "on" | "some" | "off"
}

/**
 * One week of free time to paint, hour by hour, under headings that take a part of the day or all of it. A tap marks one
 * cell. A finger that moves sideways marks days in the row it began in, and one that moves up or down scrolls the page. A
 * mouse, and Shift with an arrow, make blocks of days and hours. One element stays each cell for as long as the board
 * stands, or a finger would lose the one it began on.
 */
export function HourBoard({
  rows: latest,
  days,
  slots,
  now,
  timeZone,
  isReady,
  onMark,
  onDay,
  onHalves,
  ...grid
}: {
  "aria-labelledby": string
  "aria-describedby": string
  /** `rowsOf` */
  rows: HourRow[]
  /** Monday to Sunday. */
  days: string[]
  slots: Interval[]
  now: number
  timeZone: string
  /** Until then the board stands there and nothing on it can be pressed. */
  isReady: boolean
  corner: ReactNode
  /** All of them are free now, or none. */
  onMark: (cells: BoardCell[], on: boolean) => void
  /** Exact times: from the day above a column, or from half an hour that is only free in parts. */
  onDay: (ymd: string) => void
  onHalves: (hour: number) => void
}) {
  const t = useTexts().freeTime
  const board = useRef<HTMLDivElement>(null)
  /** A stroke that is not saved yet. Rows that come or go meanwhile wait for its end: its places are numbers of rows. */
  const [stroke, setStroke] = useState<{
    from: Spot
    to: Spot
    rows: HourRow[]
  } | null>(null)
  const rows = stroke?.rows ?? latest

  const ahead = ({ row, col }: Spot) =>
    openRange(days[col], rows[row - 1], timeZone, now)
  const cellAt = (spot: Spot): BoardCell | null => {
    const range = ahead(spot)
    return (
      range && {
        ymd: days[spot.col],
        row: rows[spot.row - 1],
        range,
        state: stateOf(slots, range),
      }
    )
  }
  /** A block of cells, and what its first one makes of all of them. */
  const marked = (from: Spot, to: Spot) => {
    const first = cellAt(from)
    const between = (a: number, b: number) =>
      Array.from({ length: Math.abs(a - b) + 1 }, (_, i) => Math.min(a, b) + i)
    return {
      on: first?.state !== "on",
      cells: between(from.row, to.row)
        .filter((row) => isMarkedWith(rows[from.row - 1], rows[row - 1]))
        .flatMap((row) =>
          between(from.col, to.col).flatMap((col) => cellAt({ row, col }) ?? [])
        ),
    }
  }
  const save = (from: Spot, to: Spot) => {
    setStroke(null)
    const { cells, on } = marked(from, to)
    if (cells.length > 0) onMark(cells, on)
  }
  const strokes = {
    show: (from: Spot, to: Spot) => setStroke({ from, to, rows }),
    save,
    drop: () => setStroke(null),
  }
  const { className, ...hand } = usePainting(board, strokes)

  const press = ({ spot, openHalves }: GridCell) => {
    const cell = cellAt(spot)
    if (!cell) return
    // It has minutes that this row cannot say.
    const isOdd = isHour(cell.row) && cell.state === "some"
    if (!isOdd) onMark([cell], cell.state !== "on")
    else if (isHalf(cell.row)) onDay(cell.ymd)
    else openHalves()
  }

  const painted = stroke && marked(stroke.from, stroke.to)
  const ranges = painted?.cells.map(({ range }) => range) ?? []
  const shown = painted?.on
    ? mergeIntervals([...slots, ...ranges])
    : subtractIntervals(slots, ranges)
  const blocks = days.map((ymd) => blocksOn(shown, ymd, rows, timeZone))

  return (
    <HourGrid
      {...grid}
      {...hand}
      ref={board}
      rows={rows}
      days={days}
      today={todayYmd(timeZone, now)}
      hourLabel={t.hour}
      partNames={t.parts}
      aria-busy={!isReady}
      isOpen={(spot) => isReady && ahead(spot) !== null}
      onDay={isReady ? onDay : undefined}
      onHalves={onHalves}
      stretch={strokes}
      className={cn(className, stroke && "cursor-grabbing")}
    >
      {(cell) => (
        <Cell
          cell={cell}
          slots={shown}
          blocks={blocks[cell.spot.col][cell.spot.row - 1]}
          range={ahead(cell.spot)}
          timeZone={timeZone}
          isReady={isReady}
          onPress={() => press(cell)}
        />
      )}
    </HourGrid>
  )
}

function Cell({
  cell,
  slots,
  blocks,
  range,
  timeZone,
  isReady,
  onPress,
}: {
  cell: GridCell
  slots: Interval[]
  blocks: Block[]
  /** null: it is over. */
  range: Interval | null
  timeZone: string
  isReady: boolean
  onPress: () => void
}) {
  const t = useTexts().freeTime
  const { row, ymd, isOpen } = cell
  const whole = rangeOf(ymd, row, timeZone)
  const state = stateOf(slots, range ?? whole)
  const isHeading = row.kind !== "hour"
  const isOver = range === null

  if (!isReady)
    return <HourCell cell={cell} className={cn(!isOver && "bg-muted")} />
  const name = t.spoken.cell({
    day: dayOfYmd(ymd),
    part: isHeading ? (row.part as keyof typeof t.parts) : undefined,
    ...clockOf(whole, timeZone),
  })
  const isOdd = isHour(row) && state === "some"
  const times = slots
    .filter((slot) => overlaps(slot, whole))
    .map((slot) => clockOf(slot, timeZone))
  return (
    <HourCell
      cell={cell}
      aria-label={
        isOdd
          ? `${name}, ${isHalf(row) ? t.spoken.some(times) : t.spoken.someHalves(times)}`
          : name
      }
      aria-pressed={
        isOdd ? undefined : state === "some" ? "mixed" : state === "on"
      }
      onClick={onPress}
      className={cn(
        "text-primary-foreground",
        // Noon, a heading of one hour, shows the time itself.
        isHeading &&
          !isHour(row) &&
          state === "on" &&
          (isOver ? "bg-primary/35" : "bg-primary hover:bg-primary"),
        isHeading &&
          !isHour(row) &&
          state === "some" &&
          (isOver
            ? "bg-primary/10"
            : "bg-[color-mix(in_oklab,var(--primary)_30%,var(--muted))]")
      )}
    >
      {!isOpen && (
        <span className="sr-only">{state === "off" ? t.over : t.overFree}</span>
      )}
      {blocks.map((block) => (
        <FreeBlock
          key={block.top}
          {...block}
          isOver={isOver}
          isTall={isHeading}
          isUpper={isHalf(row) && row.from % 1 === 0}
        />
      ))}
      {isHeading &&
        blocks.length === 0 &&
        (state === "on" ? (
          <Check
            className={cn("size-4.25", isOver && "opacity-35")}
            strokeWidth={3}
            aria-hidden="true"
          />
        ) : (
          !isOver && (
            <span
              className={cn(
                "size-1.25 rounded-full bg-muted-foreground forced-colors:bg-[CanvasText] forced-colors:forced-color-adjust-none",
                // High contrast mode leaves out the lighter fill.
                state === "some" &&
                  "forced-colors:w-3.5 forced-colors:rounded-none"
              )}
              aria-hidden="true"
            />
          )
        ))}
    </HourCell>
  )
}

/** With large text the hours stand above their rows. Then each piece stands alone, and the times are said below the board. */
function FreeBlock({
  top,
  bottom,
  goesUp,
  goesDown,
  label,
  isOver,
  isTall,
  isUpper,
}: Block & {
  isOver: boolean
  isTall: boolean
  /** The upper half of an hour has no gap below it. */
  isUpper: boolean
}) {
  return (
    <>
      <span
        aria-hidden="true"
        style={
          {
            "--top": `${top * 100}%`,
            "--bottom": `${bottom * 100}%`,
          } as CSSProperties
        }
        className={cn(
          "absolute inset-x-0 top-(--top) bottom-(--bottom) rounded-cover bg-primary forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none",
          goesUp &&
            "-top-px rounded-t-none @max-[14rem]:top-0 @max-[14rem]:rounded-t-cover",
          goesDown && [
            "rounded-b-none @max-[14rem]:rounded-b-cover",
            !isUpper && "-bottom-px @max-[14rem]:bottom-0",
          ],
          isOver && "opacity-35 forced-colors:opacity-100"
        )}
      />
      {label && label.rows >= 0.75 && (
        <span
          aria-hidden="true"
          style={{ "--from": top, "--rows": label.rows } as CSSProperties}
          className={cn(
            // Over several rows.
            "@container pointer-events-none absolute inset-x-0 top-[calc(var(--row)*var(--from)-1px)] z-1 grid h-[calc(var(--row)*var(--rows))] place-items-center overflow-hidden leading-[1.1] font-semibold @max-[14rem]:hidden forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none",
            // Two lines in one row.
            label.rows <= 1 && "leading-none",
            isTall ? "[--row:var(--part)]" : "[--row:var(--hour)]",
            isOver && "text-foreground"
          )}
        >
          {/* It only grows as far as the column has room for "18:00–". */}
          <span className="text-[length:min(0.75rem,33cqi)]">{label.text}</span>
        </span>
      )}
    </>
  )
}
