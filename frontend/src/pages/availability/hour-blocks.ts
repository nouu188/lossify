import { type Interval, overlaps } from "@/contracts/logic"
import { type HourRow, insetsIn, isOneHour, rangeOf } from "@/lib/hour-rows"
import { clockOf } from "@/pages/availability/free-hours"

/** What a free time covers of one hour, from 0 to 1. */
export interface Block {
  top: number
  bottom: number
  /** It goes on in the row above or below, without a gap. */
  goesUp: boolean
  goesDown: boolean
  /** Its times, once for each time, over `hours` from here on. */
  label?: { text: string; hours: number }
}

/** "14–16" for whole hours, "18:15–20:40" for others. */
export function hoursText(time: Interval, timeZone: string) {
  const { from, to } = clockOf(time, timeZone)
  return from.endsWith(":00") && to.endsWith(":00")
    ? `${Number(from.slice(0, 2))}–${Number(to.slice(0, 2))}`
    : `${from}–${to}`
}

/**
 * The free times of one day in each of `rows`, to the minute. Between two parts of the day a time is drawn in two pieces,
 * and the longest one carries the words.
 */
export function blocksOn(
  slots: Interval[],
  ymd: string,
  rows: HourRow[],
  timeZone: string
): Block[][] {
  const drawn = rows.map((): Block[] => [])
  const day = rangeOf(ymd, { from: 0, to: 24 }, timeZone)
  for (const slot of slots.filter((slot) => overlaps(slot, day))) {
    const pieces: { blocks: Block[]; hours: number }[] = []
    let last = -1
    rows.forEach((row, i) => {
      const hour = rangeOf(ymd, row, timeZone)
      if (!isOneHour(row) || !overlaps(slot, hour)) return
      const goesUp = last === i - 1 && rows[last]?.part === row.part
      const block = { ...insetsIn(hour, slot), goesUp, goesDown: false }
      const hours = 1 - block.top - block.bottom
      const piece = pieces.at(-1)
      if (goesUp && piece) {
        piece.blocks.at(-1)!.goesDown = true
        piece.blocks.push(block)
        piece.hours += hours
      } else pieces.push({ blocks: [block], hours })
      drawn[i].push(block)
      last = i
    })
    const [longest] = pieces.toSorted((a, b) => b.hours - a.hours)
    if (longest)
      longest.blocks[0].label = {
        text: hoursText(slot, timeZone),
        hours: longest.hours,
      }
  }
  return drawn
}
