import type { CastChange } from "@/app/api/cast-changes"
import type { SongDto, SongPart } from "@/contracts/api"

/** A song whose cast is being saved. */
export interface CastLine {
  /** The newest version the server has sent. */
  saved: SongDto
  /** What the server has not confirmed yet, oldest first. */
  waiting: CastChange[]
  /** `applyCast`. Every page loads this file, so what a change does comes with the pages where one can make it. */
  apply: (parts: SongPart[], change: CastChange) => SongPart[]
  /** Ends when nothing is waiting anymore. */
  done: Promise<void>
}

/** By song id. Kept here and not in a component: leaving the page does not stop the saving. */
export const castLines = new Map<string, CastLine>()

/**
 * What people should see for a song the server sent: with everything on top that is still on its way there. Every
 * song goes through here before it is shown, so an answer never takes a tap back.
 */
export function withWaitingCasts(song: SongDto): SongDto {
  const line = castLines.get(song.id)
  if (!line) return song
  // An answer that was on its way for longer may be older.
  if (song.version >= line.saved.version) line.saved = song
  const { saved, waiting, apply } = line
  return { ...saved, parts: waiting.reduce(apply, saved.parts) }
}
