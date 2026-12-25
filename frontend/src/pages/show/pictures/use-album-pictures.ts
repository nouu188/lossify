import {
  picturesApi,
  useGetAlbumFilesQuery,
} from "@/app/api/endpoints/pictures"
import type {
  DriveFileType,
  DriveFolderDto,
  PictureAlbumDto,
  ShowPicturesDto,
} from "@/contracts/api"
import type { SortChoice } from "@/contracts/constants"
import type { DriveRef } from "@/contracts/links"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { isApiError } from "@/lib/problem"
import type { TextsOf } from "@/texts/packs"
import type { Formatter } from "@/lib/format"

export interface Picture extends DriveRef {
  /** On our own server and not in Drive: `driveId` is its id there. */
  backstage?: BackstagePicture
  /** Known only from a folder that the server can list. */
  name?: string
  type?: DriveFileType
  /** Only in the lists of pictures that were sorted together. */
  answer?: SortChoice
}

/** `google`: Google's own view stands in for the pictures. */
export type AlbumStatus =
  "looking" | "pictures" | "closed" | "google" | "offline"

/** Asked again when it is older and somebody comes back to it. */
const FRESH_SEC = 60

/** What is in an album: the same answer for the squares, the dock and the box after adding. */
export function useAlbumPictures(
  spaceId: string,
  album: PictureAlbumDto | undefined,
  /** `skip`: a folder waits for its turn. */
  { listsFolders, skip = false }: { listsFolders: boolean; skip?: boolean }
) {
  const asks = listsFolders && album?.folder != null && !skip
  const what = {
    sid: spaceId,
    albumId: album?.id ?? "",
    resourceKey: album?.folder?.resourceKey ?? null,
  }
  const query = useGetAlbumFilesQuery(what, {
    skip: !asks,
    refetchOnMountOrArgChange: FRESH_SEC,
  })
  // Also while it waits for its turn: what is known from before is there at once, with its name.
  const { data, error, fulfilledTimeStamp } =
    picturesApi.endpoints.getAlbumFiles.useQueryState(what, {
      skip: !listsFolders || !album?.folder,
    })
  const seen = data?.show === "pictures" ? data : null

  const status = (): AlbumStatus => {
    if (!album) return "looking"
    if (!album.folder) return "pictures"
    if (!listsFolders) return "google"
    // What was there stays while Google is asked again.
    if (data) return data.show
    if (!asks) return "looking"
    if (isApiError(error)) return error.offline ? "offline" : "google"
    return "looking"
  }

  return {
    status: status(),
    pictures: (seen?.files ?? album?.files ?? []) as Picture[],
    folders: seen?.folders ?? NO_FOLDERS,
    /** What the folder is called in Drive. */
    folderName: seen?.name || null,
    /** There are more in Drive than Lossify shows. */
    more: seen?.more ?? false,
    isAsking: query.isFetching,
    /** `onlyOld`: an answer of the last minute is good enough. */
    lookAgain: ({ onlyOld }: { onlyOld: boolean }) => {
      if (!asks || query.isFetching || query.isUninitialized) return
      const isOld = Date.now() - (fulfilledTimeStamp ?? 0) > FRESH_SEC * 1000
      if (!onlyOld || isOld || data?.show !== "pictures") void query.refetch()
    },
  }
}
const NO_FOLDERS: DriveFolderDto[] = []

/** The name somebody gave it, or the one in Drive. */
export const nameOfAlbum = (
  album: PictureAlbumDto,
  folderName: string | null
): string | null => album.name || folderName

/** The same, or the day it was added: for everything that needs to be called something. */
export const titleOfAlbum = (
  { pictures }: TextsOf<"pictures">,
  format: Formatter,
  album: PictureAlbumDto,
  folderName: string | null,
  shelf: ShowPicturesDto | undefined
): string =>
  nameOfAlbum(album, folderName) ??
  pictures.album[isNamedByGoogle(album, shelf) ? "folderAddedOn" : "addedOn"]({
    day: format.dayOf(album.createdAt),
    nth: nthOfDay(format, album, shelf),
  })

/** Google knows what a listed folder is called. Until it has answered, nobody here does. */
const isNamedByGoogle = (
  { folder }: PictureAlbumDto,
  shelf: ShowPicturesDto | undefined
) => folder !== null && shelf?.listsFolders === true

/**
 * Two albums of one day must not be called the same. The oldest has no number, so that none changes its name. Folders
 * have their own words and are counted among themselves.
 */
function nthOfDay(
  format: Formatter,
  album: PictureAlbumDto,
  shelf: ShowPicturesDto | undefined
): number {
  const albums = shelf?.albums ?? []
  const older = albums.slice(albums.findIndex(({ id }) => id === album.id) + 1)
  const day = format.fullDate(album.createdAt)
  return (
    1 +
    older.filter(
      (one) =>
        !one.name &&
        isNamedByGoogle(one, shelf) === isNamedByGoogle(album, shelf) &&
        format.fullDate(one.createdAt) === day
    ).length
  )
}
