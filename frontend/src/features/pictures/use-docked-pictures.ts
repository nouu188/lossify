import {
  useGetSortListQuery,
  useGetSortQuery,
} from "@/app/api/endpoints/picture-sort"
import { useListPicturesQuery } from "@/app/api/endpoints/pictures"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import type { Docked } from "@/features/pictures/dock-context"
import { sheetFileOf } from "@/features/pictures/drive-page"
import { useFormat } from "@/hooks/use-format"
import { isApiError } from "@/lib/problem"
import {
  nameOfAlbum,
  titleOfAlbum,
  useAlbumPictures,
  type Picture,
} from "@/pages/show/pictures/use-album-pictures"
import { useBackstageAlbum } from "@/pages/show/pictures/use-backstage-album"
import { useTexts } from "@/texts"

/** The reader has left the show, or it is gone. What was loaded before is still there, so this is asked first. */
const isShut = (error: unknown) =>
  isApiError(error) && (error.status === 403 || error.status === 404)

/** What the dock turns through: from the same answers as the page beside it, so that both always show the same. */
export function useDockedPictures({ spaceId, from }: Docked) {
  const t = useTexts("pictures")
  const format = useFormat()
  const show = useGetSpaceQuery(spaceId)

  const albumId = "albumId" in from ? from.albumId : null
  const shelf = useListPicturesQuery(spaceId, { skip: albumId === null })
  const album = shelf.data?.albums.find(({ id }) => id === albumId)
  const inAlbum = useAlbumPictures(spaceId, album, {
    listsFolders: shelf.data?.listsFolders ?? false,
  })

  const songId = "songId" in from ? from.songId : null
  const songs = useListSongsQuery(spaceId, { skip: songId === null })
  const song = songs.data?.find(({ id }) => id === songId)
  const sheet = sheetFileOf(song?.chartUrl)

  const only = "sorted" in from ? from.sorted : null
  const isBackstage = "backstage" in from
  // For an album too: what is being sorted leaves the show in another way.
  const sorting = useGetSortQuery(
    { sid: spaceId },
    { skip: songId !== null || isBackstage }
  )
  const list = useGetSortListQuery(
    { sid: spaceId, only: only ?? "chosen" },
    { skip: only === null }
  )
  const backstage = useBackstageAlbum(spaceId, {
    only: isBackstage ? from.only : undefined,
    skip: !isBackstage,
  })

  const pictures: Picture[] = isBackstage
    ? backstage.inOrder
    : only
      ? (list.currentData?.pictures ?? [])
      : songId === null
        ? inAlbum.pictures
        : sheet
          ? [sheet]
          : []
  const isWaiting = isBackstage
    ? !backstage.dto || !show.data
    : only
      ? !list.currentData
      : songId === null
        ? !shelf.data || (album !== undefined && inAlbum.status === "looking")
        : !songs.data
  const nameOfList = isBackstage ? t.backstage.name : only && t.sort.names[only]
  return {
    space: show.data,
    album,
    /** undefined: nobody knows yet whether there is one. */
    sort: sorting.data?.sort,
    /** The list of sorted pictures it shows. null: something else. */
    only,
    pictures,
    isSheet: songId !== null,
    /** What the server says of the backstage pictures. undefined: these are others, or it is on its way. */
    backstage: backstage.dto,
    /** The name of the album, the list or the song. null: it has none. */
    name: nameOfList
      ? nameOfList
      : songId === null
        ? album
          ? nameOfAlbum(album, inAlbum.folderName)
          : null
        : (song?.title ?? null),
    /** The album is always called something. */
    title: nameOfList
      ? nameOfList
      : album
        ? titleOfAlbum(t, format, album, inAlbum.folderName, shelf.data)
        : (song?.title ?? ""),
    isGone:
      isShut(show.error) ||
      isShut(shelf.error) ||
      isShut(songs.error) ||
      isShut(list.error) ||
      // Somebody has removed the result.
      (only !== null && sorting.data?.sort === null) ||
      isShut(backstage.error) ||
      (!isWaiting && pictures.length === 0),
  }
}
