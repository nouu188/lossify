import { type Interval, overlaps, zonedParts } from "@/contracts/logic"
import {
  type HourRow,
  hourName,
  insetsIn,
  isHour,
  rangeOf,
} from "@/lib/hour-rows"

/** What a free time covers of one hour, or half of one, from 0 to 1. */
export interface Block {
  top: number
  bottom: number
  /** It goes on in the row above or below, without a gap. */
  goesUp: boolean
  goesDown: boolean
  /** Its times, once for each time, over so many `rows` from here on. */
  label?: { text: string; rows: number }
}

/** "14–16", "17:30–22": minutes only where there are some, as at the left of the rows. */
export function hoursText({ start, end }: Interval, timeZone: string) {
  const at = (ms: number) => zonedParts(ms, timeZone).minutes / 60
  return `${hourName(at(start))}–${hourName(at(end) || 24)}`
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
    const pieces: { blocks: Block[]; rows: number }[] = []
    let last = -1
    rows.forEach((row, i) => {
      const hour = rangeOf(ymd, row, timeZone)
      if (!isHour(row) || !overlaps(slot, hour)) return
      const goesUp = last === i - 1 && rows[last]?.part === row.part
      const block = { ...insetsIn(hour, slot), goesUp, goesDown: false }
      const height = 1 - block.top - block.bottom
      const piece = pieces.at(-1)
      if (goesUp && piece) {
        piece.blocks.at(-1)!.goesDown = true
        piece.blocks.push(block)
        piece.rows += height
      } else pieces.push({ blocks: [block], rows: height })
      drawn[i].push(block)
      last = i
    })
    const [longest] = pieces.toSorted((a, b) => b.rows - a.rows)
    if (longest)
      longest.blocks[0].label = {
        text: hoursText(slot, timeZone),
        rows: longest.rows,
      }
  }
  return drawn
}
