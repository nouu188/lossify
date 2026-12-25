import type { CastLine } from "@/app/api/waiting-casts"
import type { SongDto, SongPart } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { mergePeople } from "@/lib/merge-people"

/**
 * One change of who is on a part. It says what somebody added and took off, so it can go on top of whatever the
 * part holds by the time it is saved. null: the song does not have the part.
 */
export interface PeopleChange {
  part: string
  /** Tells which part it is, also when it gets another name meanwhile. The song may have to get the part first. */
  partId: string
  /** Others of the same name in the song, such as a second guitar. None of them is ever taken for this one. */
  twins: string[]
  before: string[] | null
  after: string[] | null
  /** Takes away the message that offers to undo this change, when there is nothing to undo after all. */
  closeUndo?: () => void
}

/** What was taken out of a song: the parts with their places, first to last. */
interface Taken {
  /** Ids of all parts that the song had. Another one of the same name was added since. */
  had: string[]
  parts: { part: SongPart; at: number }[]
}

/**
 * Parts of one name that are removed from the song: all of them, or none when somebody else has just put a person on
 * one. Whoever removes them does not know about that person.
 */
export interface PartRemoval {
  part: string
  /** As the reader saw them. */
  seen: SongPart[]
  /** What it took from the song as it was by then. Undo brings back that, and nobody who was taken off in between. */
  taken: Taken
  closeUndo?: () => void
}

/** Undo of a removal. */
interface PartReturn {
  part: string
  undoes: PartRemoval
  /** Whoever has left the show since does not come back this way. */
  isHere: (memberId: string) => boolean
  closeUndo?: () => void
}

export type CastChange = PeopleChange | PartRemoval | PartReturn

export const isRemoval = (change: CastChange): change is PartRemoval =>
  "seen" in change
export const isReturn = (change: CastChange): change is PartReturn =>
  "undoes" in change

const NOTHING: Taken = { had: [], parts: [] }

export function removalOf(song: SongDto, seen: SongPart[]): PartRemoval {
  const removal = { part: seen[0].name, seen, taken: NOTHING }
  return { ...removal, taken: takenFrom(song.parts, removal) }
}

function takenFrom(parts: SongPart[], { seen, taken }: PartRemoval): Taken {
  const here = parts.flatMap((part, at) => {
    const before = seen.find(({ id }) => id === part.id)
    return before ? [{ part, at, before }] : []
  })
  // This has gone out once already, or somebody else has removed them as well.
  if (here.length === 0) return taken
  const isNews = ({ part, before }: (typeof here)[number]) =>
    part.memberIds.some((id) => !before.memberIds.includes(id))
  if (here.some(isNews)) return NOTHING
  return {
    had: parts.map(({ id }) => id),
    parts: here.map(({ part, at }) => ({ part, at })),
  }
}

/** Each part to its old place, or joined to one that somebody has added again since. */
function putBack(now: SongPart[], { undoes, isHere }: PartReturn): SongPart[] {
  const { had, parts } = undoes.taken
  return parts.reduce((all, { part, at }) => {
    const memberIds = part.memberIds.filter(isHere)
    const again =
      all.find(({ id }) => id === part.id) ??
      all.find((p) => sameName(p.name, part.name) && !had.includes(p.id))
    if (!again) return all.toSpliced(at, 0, { ...part, memberIds })
    const together = mergePeople([], memberIds, again.memberIds)
    return all.map((p) => (p === again ? { ...p, memberIds: together } : p))
  }, now)
}

export function applyCast(parts: SongPart[], change: CastChange): SongPart[] {
  if (isRemoval(change)) {
    const gone = takenFrom(parts, change).parts
    return parts.filter(({ id }) => !gone.some(({ part }) => part.id === id))
  }
  if (isReturn(change)) return putBack(parts, change)
  const { part: name, partId, twins, before, after } = change
  const now =
    parts.find((part) => part.id === partId) ??
    // Somebody else has added the same part at the same time.
    parts.find((part) => sameName(part.name, name) && !twins.includes(part.id))
  if (!now)
    return after ? [...parts, { id: partId, name, memberIds: after }] : parts
  const memberIds = mergePeople(before ?? [], after ?? [], now.memberIds)
  // The part itself is taken back only while nobody else has put somebody on it.
  if (!after && memberIds.length === 0) return parts.filter((p) => p !== now)
  return parts.map((part) => (part === now ? { ...part, memberIds } : part))
}

/** What goes to the server. Each removal notes what it takes from the version that this is based on. */
export const castToSend = ({ saved, waiting }: CastLine): SongPart[] =>
  waiting.reduce((parts, change) => {
    if (isRemoval(change)) change.taken = takenFrom(parts, change)
    return applyCast(parts, change)
  }, saved.parts)
