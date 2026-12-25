import { MINUTE } from "@/contracts/logic"
import { readDraft, writeDraft } from "@/hooks/use-draft"

/** As long as the server can bring them back. */
const KEPT_MS = 15 * MINUTE

/** Something this person took out of a show a moment ago. */
export interface RemovedPictures {
  undoId: string
  until: number
  albumId: string
  /** What the page called the album. */
  name: string
  /** null: nobody here knows how many are in the folder. */
  pictures: number | null
  /** The whole album, and not one picture of it. */
  isAlbum: boolean
}

const keyOf = (spaceId: string) => `removed-pictures-${spaceId}`

/** Newest first. */
export const recentRemovals = (spaceId: string): RemovedPictures[] =>
  (readDraft<RemovedPictures[]>(keyOf(spaceId)) ?? []).filter(
    ({ until }) => until > Date.now()
  )

export const rememberRemoval = (
  spaceId: string,
  removal: Omit<RemovedPictures, "until">
): void =>
  writeDraft(keyOf(spaceId), [
    { ...removal, until: Date.now() + KEPT_MS },
    ...recentRemovals(spaceId),
  ])

export const forgetRemoval = (spaceId: string, undoId: string): void =>
  writeDraft(
    keyOf(spaceId),
    recentRemovals(spaceId).filter((removal) => removal.undoId !== undoId)
  )

export interface RemovedRow extends Pick<
  RemovedPictures,
  "albumId" | "name" | "pictures" | "isAlbum"
> {
  /** In the order in which they have to be undone. */
  undoIds: string[]
}

/** One row for each album, however many pictures were taken out of it one after the other. */
export function removedRows(
  removals: readonly RemovedPictures[]
): RemovedRow[] {
  const rows = new Map<string, RemovedRow>()
  for (const { albumId, name, pictures, isAlbum, undoId } of removals) {
    const row = rows.get(albumId)
    rows.set(
      albumId,
      row
        ? {
            ...row,
            pictures:
              row.pictures === null || pictures === null
                ? null
                : row.pictures + pictures,
            isAlbum: row.isAlbum || isAlbum,
            undoIds: [...row.undoIds, undoId],
          }
        : { albumId, name, pictures, isAlbum, undoIds: [undoId] }
    )
  }
  return [...rows.values()]
}
