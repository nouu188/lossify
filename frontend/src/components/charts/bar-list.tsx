import type { ReactNode } from "react"

import { Segments, type Part } from "@/components/charts/segments"

export interface BarRow {
  key: string
  label: ReactNode
  bars: {
    /** Laid end to end. Together they are the length of the bar. */
    parts: Part[]
    /** At the tip: "8 songs". */
    text: string
  }[]
}

const lengthOf = (bar: BarRow["bars"][number]) =>
  bar.parts.reduce((sum, part) => sum + part.value, 0)

/**
 * Rows of bars that start at one line and share one scale. Every bar says its number, so there is no axis and
 * nothing to hover. `max`: the longest bar of all rows, also of those not shown, so opening the rest moves nothing.
 */
export function BarList({
  rows,
  max,
  label,
}: {
  rows: BarRow[]
  max: number
  label: string
}) {
  return (
    <ul aria-label={label} className="@container grid gap-5 @xl:gap-4">
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-5 gap-y-1.5 @xl:grid-cols-[13rem_minmax(0,1fr)]"
        >
          <div className="min-w-0">{row.label}</div>
          <div className="grid gap-1">
            {row.bars.map((bar) => (
              <div key={bar.text} className="flex items-center gap-2.5 text-sm">
                {lengthOf(bar) > 0 && (
                  <span
                    aria-hidden="true"
                    // The room on the right is for the longest text at the tip.
                    style={{
                      width: `calc((100% - 6.5rem) * ${lengthOf(bar) / Math.max(max, 1)})`,
                    }}
                    className="flex h-3.5 shrink-0 overflow-hidden rounded-r-cover"
                  >
                    <Segments parts={bar.parts} />
                  </span>
                )}
                <span className="whitespace-nowrap">{bar.text}</span>
              </div>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
