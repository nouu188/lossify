import type { PictureAlbumDto, PicturesChangedDto } from "@/contracts/api"

/** What somebody added a moment ago. */
export interface Added {
  undoId: string
  /** The album it was added from. null: from the button at the top. */
  from: string | null
  albums: {
    albumId: string
    /** The pictures that are new in it. null: a folder, all of it. */
    driveIds: string[] | null
  }[]
}

export const addedOf = (
  { undoId, albums }: PicturesChangedDto,
  before: readonly PictureAlbumDto[],
  from: string | null
): Added => ({
  undoId,
  from,
  albums: albums.map(({ id, folder, files }) => {
    const known = before.find((album) => album.id === id)?.files ?? []
    return {
      albumId: id,
      driveIds: folder
        ? null
        : files
            .map(({ driveId }) => driveId)
            .filter((id) => !known.some(({ driveId }) => driveId === id)),
    }
  }),
})

/** The album that all of it went into, if it was added from there. Then what became of it is said there too. */
export const placeOf = (
  { from }: Pick<Added, "from">,
  parts: Added["albums"]
): string | null =>
  parts.every(({ albumId }) => albumId === from) ? from : null

/** What is still there of it. Somebody may have undone it, or taken it off again. */
export const stillThere = (
  added: Added | null,
  albums: readonly PictureAlbumDto[]
): Added["albums"] =>
  (added?.albums ?? []).filter(({ albumId, driveIds }) => {
    const album = albums.find(({ id }) => id === albumId)
    return (
      album !== undefined &&
      (driveIds === null ||
        album.files.some(({ driveId }) => driveIds.includes(driveId)))
    )
  })
