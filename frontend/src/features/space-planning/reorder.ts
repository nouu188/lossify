/**
 * Lineup reordering, kept as a pure function because the index arithmetic is
 * where this feature has repeatedly gone wrong.
 *
 * The lineup is one continuous order across the whole show, so any move
 * reindexes every song rather than only the concept that changed.
 */

export type DropEdge = "before" | "after"

export type ReorderableSong = {
  id: string
  sectionId: string
  order: number
}

export type ReorderResult = {
  id: string
  sectionId: string
  order: number
}

export function reorderLineup<TSong extends ReorderableSong>({
  songs,
  sectionIds,
  draggedSongId,
  targetSectionId,
  targetSongId,
  edge = "before",
}: {
  songs: TSong[]
  /** Concept ids in show order. Songs outside these concepts are ignored. */
  sectionIds: string[]
  draggedSongId: string
  targetSectionId: string
  /** Omitted when the song was dropped on a concept header. */
  targetSongId?: string
  edge?: DropEdge
}): ReorderResult[] {
  if (draggedSongId === targetSongId) return []

  const draggedSong = songs.find((song) => song.id === draggedSongId)
  if (!draggedSong) return []
  if (!sectionIds.includes(targetSectionId)) return []

  const songsBySection = new Map(
    sectionIds.map((sectionId) => [
      sectionId,
      songs
        .filter((song) => song.sectionId === sectionId)
        .sort((left, right) => left.order - right.order),
    ])
  )

  const sourceSongs = songsBySection.get(draggedSong.sectionId)
  const targetSongs = songsBySection.get(targetSectionId)
  if (!sourceSongs || !targetSongs) return []

  const sourceIndex = sourceSongs.findIndex((song) => song.id === draggedSongId)
  if (sourceIndex < 0) return []
  sourceSongs.splice(sourceIndex, 1)

  // Indices below are post-removal, which is what makes a move inside a single
  // concept land where it was dropped rather than one position off.
  let targetIndex: number
  if (targetSongId) {
    const found = targetSongs.findIndex((song) => song.id === targetSongId)
    targetIndex =
      found < 0 ? targetSongs.length : found + (edge === "after" ? 1 : 0)
  } else {
    // Dropped on a concept header, which sits above that concept's songs.
    targetIndex = 0
  }

  targetSongs.splice(targetIndex, 0, {
    ...draggedSong,
    sectionId: targetSectionId,
  })

  return sectionIds
    .flatMap((sectionId) => songsBySection.get(sectionId) ?? [])
    .map((song, index) => ({
      id: song.id,
      sectionId: song.sectionId,
      order: index + 1,
    }))
}

/**
 * Position for the up and down controls: step onto the neighbour's side.
 *
 * Moving down used to jump to the row after the neighbour, which skipped the
 * last position of a concept whenever the neighbour was that concept's final
 * song.
 */
export function shiftTarget<TSong extends ReorderableSong>({
  songs,
  sectionIds,
  songId,
  direction,
}: {
  songs: TSong[]
  sectionIds: string[]
  songId: string
  direction: -1 | 1
}): { targetSectionId: string; targetSongId: string; edge: DropEdge } | null {
  const ordered = sectionIds.flatMap((sectionId) =>
    songs
      .filter((song) => song.sectionId === sectionId)
      .sort((left, right) => left.order - right.order)
  )

  const currentIndex = ordered.findIndex((song) => song.id === songId)
  if (currentIndex < 0) return null

  const neighbor = ordered[currentIndex + direction]
  if (!neighbor) return null

  return {
    targetSectionId: neighbor.sectionId,
    targetSongId: neighbor.id,
    edge: direction === -1 ? "before" : "after",
  }
}
