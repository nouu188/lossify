import type { LineupSection, SongDto } from "@/contracts/api"
import { ASSUMED_SONG_SEC, lineupNumbers } from "@/contracts/logic"

export interface LineupViewSection extends LineupSection {
  songs: SongDto[]
  /** Seconds after the start of the show at which this section begins. */
  startSec: number
  seconds: number
  /** Not all lengths before it, or in it, are known: say "about". */
  startsAbout: boolean
  takesAbout: boolean
}

export interface LineupView {
  sections: LineupViewSection[]
  numbers: Record<string, number>
  songCount: number
  seconds: number
  /** Some lengths are assumed: say "about". */
  estimated: boolean
}

/** Joins the running order with the loaded songs. Songs removed elsewhere in the meantime are skipped. */
export function buildLineupView(
  lineup: LineupSection[],
  songs: SongDto[]
): LineupView {
  const byId = new Map(songs.map((s) => [s.id, s]))
  let clock = 0
  let estimated = false
  const sections = lineup.map((section) => {
    const known = section.songIds
      .map((id) => byId.get(id))
      .filter((s) => s !== undefined)
    const startSec = clock
    const startsAbout = estimated
    const takesAbout = known.some((song) => song.durationSec === null)
    for (const song of known) clock += song.durationSec ?? ASSUMED_SONG_SEC
    estimated ||= takesAbout
    return {
      ...section,
      songIds: known.map((s) => s.id),
      songs: known,
      startSec,
      seconds: clock - startSec,
      startsAbout,
      takesAbout,
    }
  })
  const numbers = lineupNumbers(sections)
  return {
    sections,
    numbers,
    songCount: Object.keys(numbers).length,
    seconds: clock,
    estimated,
  }
}

/** Keeps only the given songs; numbers and clock stay those of the whole show. */
export function filterLineupView(
  view: LineupView,
  songIds: Set<string>
): LineupView {
  return {
    ...view,
    sections: view.sections
      .map((section) => ({
        ...section,
        songs: section.songs.filter((s) => songIds.has(s.id)),
      }))
      .filter((section) => section.songs.length > 0),
  }
}
