import type {
  OrderSection,
  OrderSong,
} from "@/pages/show/setlist/running-order"
import type { Place } from "@/pages/show/stage/walk"

/** The last lineup loaded for a show, for venues without signal. Names, never emails or readiness. */
export interface SavedLineup {
  savedAt: number
  /** The show's club. Missing in copies that an older version saved. */
  workspaceId?: string
  showName: string
  memberId: string | null
  order: OrderSection[]
}

/** Where the reader stopped, so a reload in the middle of a show changes nothing. */
export interface Progress {
  place: Place | null
  clockStartedAt: number | null
}

const PREFIX = "Lossify.stage."
const lineupKey = (spaceId: string) => `${PREFIX}lineup.v1.${spaceId}`
const progressKey = (spaceId: string) => `${PREFIX}progress.v1.${spaceId}`
/** Yesterday's rehearsal must not decide where tonight's show opens. */
const PROGRESS_LASTS = 6 * 3_600_000

function read<T>(key: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Blocked or full storage: the stage still works from memory.
  }
}

export function savedLineup(spaceId: string): SavedLineup | null {
  const saved = read<SavedLineup>(lineupKey(spaceId))
  if (!saved) return null
  // Copies saved before songs had a tempo know neither.
  const withTempo = (song: OrderSong): OrderSong => ({
    ...song,
    tempo: song.tempo ?? null,
    meter: song.meter ?? null,
  })
  return {
    ...saved,
    order: saved.order.map((section) => ({
      ...section,
      songs: section.songs.map(withTempo),
    })),
  }
}
export const saveLineup = (spaceId: string, lineup: SavedLineup) =>
  write(lineupKey(spaceId), lineup)

export function forgetLineup(spaceId: string) {
  try {
    window.localStorage.removeItem(lineupKey(spaceId))
  } catch {
    // Nothing was stored.
  }
}

export function savedProgress(spaceId: string): Progress {
  const saved = read<Progress & { touchedAt: number }>(progressKey(spaceId))
  if (!saved || Date.now() - saved.touchedAt > PROGRESS_LASTS)
    return { place: null, clockStartedAt: null }
  return { place: saved.place, clockStartedAt: saved.clockStartedAt }
}

export const saveProgress = (spaceId: string, progress: Progress) =>
  write(progressKey(spaceId), { ...progress, touchedAt: Date.now() })

/**
 * Removes the copies of shows that the reader has been taken out of, or that were deleted. A copy of an older version
 * says nothing about its club: it goes too, and is saved again when the stage is next opened.
 */
export function forgetLineups(
  isGone: (spaceId: string, workspaceId: string | undefined) => boolean
) {
  const prefix = lineupKey("")
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
      .filter((id) => isGone(id, savedLineup(id)?.workspaceId))
      .forEach(forgetLineup)
  } catch {
    // Nothing was stored.
  }
}

/** Removes every saved copy, after logging out or leaving the club: whoever looks next may not be in these shows. */
export function forgetStage() {
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key))
  } catch {
    // Nothing was stored.
  }
}
