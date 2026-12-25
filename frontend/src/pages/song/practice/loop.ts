import type { SongCue } from "@/contracts/api"
import { formatLength } from "@/lib/duration"

/** Shorter than this is a slip of the finger, not a passage. */
export const MIN_LOOP_SEC = 1

export interface Section {
  id: string
  label: string
  start: number
  end: number
  /** Who sings or plays here. */
  memberIds: string[]
}

/** `end` is null while someone has chosen where to start but not yet where to stop. */
export interface Loop {
  label: string | null
  start: number
  end: number | null
}

/** Each marked part lasts until the next one, the last until the end of the song. */
export function sectionsOf(cues: SongCue[], duration: number): Section[] {
  return cues.map((cue, i) => ({
    id: cue.id,
    label: cue.label,
    start: cue.atSec,
    end: cues[i + 1]?.atSec ?? Math.max(duration, cue.atSec + MIN_LOOP_SEC),
    memberIds: cue.memberIds,
  }))
}

export const sectionAt = (sections: Section[], time: number) =>
  sections.findLast((s) => s.start <= time + 0.05)

/**
 * What the Repeat button does next: repeat the marked part being played; without marked parts, set the start,
 * then the end; pressed while repeating, stop.
 */
export function nextLoop(
  loop: Loop | null,
  time: number,
  sections: Section[]
): Loop | null {
  if (loop?.end != null) return null
  if (loop)
    return time - loop.start >= MIN_LOOP_SEC ? { ...loop, end: time } : null
  const section = sectionAt(sections, time)
  return section
    ? { label: section.label, start: section.start, end: section.end }
    : { label: null, start: time, end: null }
}

/** Moves one end of a loop by a little, keeping it inside the song and long enough to be useful. */
export function nudgeLoop(
  loop: Loop,
  edge: "start" | "end",
  by: number,
  duration: number
): Loop {
  if (loop.end === null) return loop
  const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max)
  return edge === "start"
    ? {
        ...loop,
        label: null,
        start: clamp(loop.start + by, 0, loop.end - MIN_LOOP_SEC),
      }
    : {
        ...loop,
        label: null,
        end: clamp(loop.end + by, loop.start + MIN_LOOP_SEC, duration),
      }
}

/** "0:52.5": the ends of a loop move by less than a second. */
export function formatTenths(seconds: number): string {
  const tenths = Math.round(seconds * 10)
  return `${formatLength(tenths / 10)}.${tenths % 10}`
}

/** "Verse", then "Verse 2", "Verse 3". */
export function nextPartName(
  name: string,
  cues: Pick<SongCue, "label">[]
): string {
  const taken = new Set(cues.map((c) => c.label.toLowerCase()))
  if (!taken.has(name.toLowerCase())) return name
  let n = 2
  while (taken.has(`${name} ${n}`.toLowerCase())) n++
  return `${name} ${n}`
}
