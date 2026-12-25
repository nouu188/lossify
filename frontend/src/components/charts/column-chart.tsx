import { ticksFor } from "@/components/charts/axis"
import { Readout } from "@/components/charts/readout"
import { Segments } from "@/components/charts/segments"
import type { Tone } from "@/components/charts/tones"
import { useReadout } from "@/components/charts/use-readout"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

export interface Column {
  key: string
  /** The time it stands for: "30 Nov to 6 Dec". */
  name: string
  /** Under the column: a number, or the name of a month, which keeps only its first letter where many share a narrow screen. */
  tick: string
  /** A second line where a new month or year starts. Empty for the others. */
  group: string
  /** This time is not over yet: the column is striped, and its number can still grow. */
  open?: boolean
  /** One number per series. */
  values: number[]
}

/** In rem. */
const HEIGHT = 12
/** The number on top of a column. */
const NUMBER = 1.25
/** One person in a week is not a peak: up to this many, the chart stays low. */
const FEW = 4

/**
 * Columns over time, stacked when there is more than one series. A single series carries its numbers on the
 * columns; a stack has an axis, and its numbers are in the readout.
 */
export function ColumnChart({
  label,
  columns,
  series,
  atRest,
  sentence,
}: {
  label: string
  /** Bottom to top. */
  series: { tone: Tone; label: string }[]
  columns: Column[]
  /** What the readout says while no column is picked. */
  atRest: string
  /** One column in words, for the readout and for screen readers. */
  sentence: (index: number) => string
}) {
  const t = useTexts()
  const { shortNumber } = t.units
  // The keyboard comes in at the newest column.
  const { active, group, mark } = useReadout(columns.length, columns.length - 1)
  const stacked = series.length > 1
  const totals = columns.map((c) => c.values.reduce((a, b) => a + b, 0))
  const ticks = ticksFor(Math.max(...totals))
  const peak = Math.max(...totals, 1)
  const top = stacked ? ticks[ticks.length - 1] : peak
  const height = stacked
    ? HEIGHT
    : NUMBER + (HEIGHT - NUMBER) * Math.min(1, peak / FEW)
  const valueOf = (i: number) =>
    active === null
      ? columns.reduce((sum, column) => sum + column.values[i], 0)
      : columns[active].values[i]

  return (
    <div className="@container">
      <Readout
        title={active === null ? atRest : sentence(active)}
        items={
          stacked ? series.map((s, i) => ({ ...s, value: valueOf(i) })) : []
        }
      />
      <div className="mt-4 flex">
        {stacked && (
          <div
            aria-hidden="true"
            style={{ height: `${height}rem` }}
            className="relative shrink-0 pr-2 text-right text-xs text-muted-foreground"
          >
            {/* The widest number holds the room. */}
            <span className="invisible">{shortNumber(top)}</span>
            {ticks.map((tick) => (
              <span
                key={tick}
                style={{ bottom: `${(tick / top) * 100}%` }}
                className="absolute right-2 translate-y-1/2 leading-none"
              >
                {shortNumber(tick)}
              </span>
            ))}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-label={label}
            style={{ height: `${height}rem` }}
            className="relative flex"
            {...group}
          >
            {(stacked ? ticks : [0]).map((tick) => (
              <span
                key={tick}
                aria-hidden="true"
                style={{ bottom: `${(tick / top) * 100}%` }}
                className={cn(
                  "pointer-events-none absolute inset-x-0 border-b",
                  tick === 0 && "border-input"
                )}
              />
            ))}
            {columns.map((column, i) => (
              <button
                key={column.key}
                {...mark(i)}
                aria-label={
                  stacked
                    ? t.shared.chart.withNumbers({
                        name: sentence(i),
                        parts: series.map(({ label }, at) => ({
                          label,
                          value: column.values[at],
                        })),
                      })
                    : sentence(i)
                }
                className={cn(
                  "relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end rounded-t-cover",
                  active === i && "bg-foreground/6"
                )}
              >
                {!stacked && (
                  <span
                    className={cn(
                      "pb-1 text-xs leading-none",
                      totals[i] === 0
                        ? "text-muted-foreground"
                        : "font-semibold"
                    )}
                  >
                    {shortNumber(totals[i])}
                  </span>
                )}
                {totals[i] > 0 && (
                  <span
                    data-column
                    style={{
                      height: stacked
                        ? `${(totals[i] / top) * 100}%`
                        : `calc((100% - ${NUMBER}rem) * ${totals[i] / top})`,
                    }}
                    className="relative flex w-3/5 max-w-8 flex-col-reverse overflow-hidden rounded-t-cover"
                  >
                    <Segments
                      upright
                      parts={series.map(({ tone }, at) => ({
                        tone,
                        value: column.values[at],
                      }))}
                    />
                    {column.open && (
                      <span className="absolute inset-0 chart-stripes" />
                    )}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="flex pt-1.5 text-center text-xs text-muted-foreground"
          >
            {columns.map((column, i) => (
              <span
                key={column.key}
                className="flex min-w-0 flex-1 flex-col items-center whitespace-nowrap"
              >
                <span
                  className={cn(
                    active === i && "font-semibold text-foreground"
                  )}
                >
                  {column.open || /^\d/.test(column.tick) ? (
                    column.tick
                  ) : (
                    <>
                      {column.tick[0]}
                      <span
                        className={cn(
                          columns.length > 8 && "@max-[27rem]:hidden"
                        )}
                      >
                        {column.tick.slice(1)}
                      </span>
                    </>
                  )}
                </span>
                {column.group && <span>{column.group}</span>}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
