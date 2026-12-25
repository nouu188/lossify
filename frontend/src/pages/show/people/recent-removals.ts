import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { MINUTE } from "@/contracts/logic"
import { readDraft, writeDraft } from "@/hooks/use-draft"
import type { TextsOf } from "@/texts/packs"

/** As long as the server can bring somebody back with everything. */
const KEPT_MS = 15 * MINUTE

/** Somebody this person took out of a show a moment ago. Adding them again undoes it. */
export interface Removal {
  memberId: string
  undoId: string
  until: number
  /** How many songs they were on. */
  songs: number
  /** The parts that nobody was on after that. */
  emptiedPartIds: string[]
}

const keyOf = (spaceId: string) => `removed-${spaceId}`

export const recentRemovals = (spaceId: string): Removal[] =>
  (readDraft<Removal[]>(keyOf(spaceId)) ?? []).filter(
    (removal) => removal.until > Date.now()
  )

export function forgetRemoval(spaceId: string, memberId: string): void {
  writeDraft(
    keyOf(spaceId),
    recentRemovals(spaceId).filter((r) => r.memberId !== memberId)
  )
}

/** `songs` as they were before. */
export function rememberRemoval(
  spaceId: string,
  { memberId }: Pick<SpaceMemberDto, "memberId">,
  undoId: string,
  songs: SongDto[]
): void {
  const theirs = songs
    .map((song) => song.parts.filter((p) => p.memberIds.includes(memberId)))
    .filter((parts) => parts.length > 0)
  forgetRemoval(spaceId, memberId)
  writeDraft(keyOf(spaceId), [
    ...recentRemovals(spaceId),
    {
      memberId,
      undoId,
      until: Date.now() + KEPT_MS,
      songs: theirs.length,
      emptiedPartIds: theirs
        .flat()
        .filter((part) => part.memberIds.length === 1)
        .map((part) => part.id),
    } satisfies Removal,
  ])
}

/** What adding them again brings back. Nobody is taken off a part for it. */
export const returnText = (
  { people }: TextsOf<"show">,
  { songs, emptiedPartIds }: Removal,
  songsNow: SongDto[]
): string =>
  people.add.returns({
    songs,
    takenOver: songsNow.some((song) =>
      song.parts.some(
        (part) => emptiedPartIds.includes(part.id) && part.memberIds.length > 0
      )
    ),
  })
