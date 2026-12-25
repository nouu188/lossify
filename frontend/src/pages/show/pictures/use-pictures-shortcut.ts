import { useGetBackstageQuery } from "@/app/api/endpoints/backstage"
import { useGetSortQuery } from "@/app/api/endpoints/picture-sort"
import { useListPicturesQuery } from "@/app/api/endpoints/pictures"

/**
 * What the shortcut to the pictures of a show leads to: sorting them, while there are some that nobody has seen, or
 * looking at them, also when the show has only backstage pictures. null: to nothing, or nobody knows yet. `showId`
 * null: not asked.
 */
export function usePicturesShortcut(
  showId: string | null
): "sort" | "see" | null {
  const skip = showId === null
  const shelf = useListPicturesQuery(showId ?? "", { skip })
  const hasAlbums = (shelf.data?.albums.length ?? 0) > 0
  const sorting = useGetSortQuery({ sid: showId ?? "" }, { skip: !hasAlbums })
  const backstage = useGetBackstageQuery(showId ?? "", { skip })
  // Not before the answers are there: a button that changes its words under the finger leads somewhere else.
  if (skip || shelf.isLoading || sorting.isLoading) return null
  if (sorting.data?.sort?.state === "open") return "sort"
  const hasPictures = hasAlbums || (backstage.data?.pictures.length ?? 0) > 0
  return hasPictures ? "see" : null
}
