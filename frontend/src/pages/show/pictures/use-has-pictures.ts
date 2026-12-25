import { useListPicturesQuery } from "@/app/api/endpoints/pictures"

/** For the shortcuts to them. null: not asked. While nobody knows, and when it cannot be known: no. */
export const useHasPictures = (showId: string | null): boolean =>
  (useListPicturesQuery(showId ?? "", { skip: showId === null }).data?.albums
    .length ?? 0) > 0
