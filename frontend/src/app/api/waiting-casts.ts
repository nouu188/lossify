import type { SongDto, SongPart } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { mergePeople } from "@/lib/merge-people"

/**
 * One change of who is on a part. It says what somebody added and took off, so it can go on top of whatever the
 * part holds by the time it is saved. null: the song does not have the part.
 */
export interface CastChange {
  part: string
  /** Tells which part it is, also when it gets another name meanwhile. The song may have to get the part first. */
  partId: string
  before: string[] | null
  after: string[] | null
  /** Takes away the message that offers to undo this change, when there is nothing to undo after all. */
  closeUndo?: () => void
}

export const undoOf = (change: CastChange): CastChange => ({
  part: change.part,
  partId: change.partId,
  before: change.after,
  after: change.before,
})

export function applyCast(
  parts: SongPart[],
  { part: name, partId, before, after }: CastChange
): SongPart[] {
  const now =
    parts.find((part) => part.id === partId) ??
    // Somebody else has added the same part at the same time.
    parts.find((part) => sameName(part.name, name))
  if (!now)
    return after ? [...parts, { id: partId, name, memberIds: after }] : parts
  const memberIds = mergePeople(before ?? [], after ?? [], now.memberIds)
  // The part itself is taken back only while nobody else has put somebody on it.
  if (!after && memberIds.length === 0) return parts.filter((p) => p !== now)
  return parts.map((part) => (part === now ? { ...part, memberIds } : part))
}

/** A song whose cast is being saved. */
export interface CastLine {
  /** The newest version the server has sent. */
  saved: SongDto
  /** What the server has not confirmed yet, oldest first. */
  waiting: CastChange[]
  /** Ends when nothing is waiting anymore. */
  done: Promise<void>
}

/** By song id. Kept here and not in a component: leaving the page does not stop the saving. */
export const castLines = new Map<string, CastLine>()

export const castOf = ({ saved, waiting }: CastLine): SongPart[] =>
  waiting.reduce(applyCast, saved.parts)

/**
 * What people should see for a song the server sent: with everything on top that is still on its way there. Every
 * song goes through here before it is shown, so an answer never takes a tap back.
 */
export function withWaitingCasts(song: SongDto): SongDto {
  const line = castLines.get(song.id)
  if (!line) return song
  // An answer that was on its way for longer may be older.
  if (song.version >= line.saved.version) line.saved = song
  return { ...line.saved, parts: castOf(line) }
}
