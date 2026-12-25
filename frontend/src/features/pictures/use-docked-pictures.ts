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

  const pictures: Picture[] =
    songId === null ? inAlbum.pictures : sheet ? [sheet] : []
  const isWaiting =
    songId === null
      ? !shelf.data || (album !== undefined && inAlbum.status === "looking")
      : !songs.data
  return {
    space: show.data,
    album,
    pictures,
    isSheet: songId !== null,
    /** The name of the album or the song. null: it has none. */
    name:
      songId === null
        ? album
          ? nameOfAlbum(album, inAlbum.folderName)
          : null
        : (song?.title ?? null),
    /** The album is always called something. */
    title: album
      ? titleOfAlbum(t, format, album, inAlbum.folderName, shelf.data)
      : (song?.title ?? ""),
    isGone:
      isShut(show.error) ||
      isShut(shelf.error) ||
      isShut(songs.error) ||
      (!isWaiting && pictures.length === 0),
  }
}
