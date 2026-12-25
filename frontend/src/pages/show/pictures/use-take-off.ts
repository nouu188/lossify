import { useHidePictureMutation } from "@/app/api/endpoints/picture-sort"
import {
  useRemoveAlbumMutation,
  useRemovePictureMutation,
  useUndoPicturesMutation,
} from "@/app/api/endpoints/pictures"
import { useAppDispatch } from "@/app/hooks"
import type { PictureAlbumDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { isBecause, mayWorkLater } from "@/lib/problem"
import {
  forgetRemoval,
  rememberRemoval,
} from "@/pages/show/pictures/recent-removals"
import { dropPicture, loadPictures } from "@/pages/show/pictures/shown-pictures"
import { useTexts } from "@/texts"

/** The server has no undo id for a picture that is only hidden: its own id brings it back. */
const HIDDEN = "hidden-"

/** Takes albums and pictures out of a show and brings them back. In Google Drive nothing changes. */
export function useTakeOff(spaceId: string) {
  const { pictures: t } = useTexts("pictures")
  const [removeAlbum] = useRemoveAlbumMutation()
  const [removePicture] = useRemovePictureMutation()
  const [undoPictures, { isLoading: isUndoing }] = useUndoPicturesMutation()
  const [hide, { isLoading: isHiding }] = useHidePictureMutation()
  const dispatch = useAppDispatch()

  const setHidden = (driveId: string, isHidden: boolean) =>
    hide({ sid: spaceId, body: { driveId, isHidden } }).unwrap()
  const bringBack = async (undoId: string) => {
    if (!undoId.startsWith(HIDDEN))
      return void (await undoPictures({ sid: spaceId, undoId }).unwrap())
    await setHidden(undoId.slice(HIDDEN.length), false)
    dispatch(loadPictures(spaceId))
  }

  /** The newest first. False: it stopped, and the rest can be tried again. What never works any more counts as done. */
  const undo = async (undoIds: string[]): Promise<boolean> => {
    let refusal: unknown = null
    for (const [i, undoId] of undoIds.entries())
      try {
        await bringBack(undoId)
        forgetRemoval(spaceId, undoId)
      } catch (error) {
        // Where the show is full it works again as soon as somebody has made room.
        if (
          mayWorkLater(error) ||
          isBecause(error, "album/max", "picture/max")
        ) {
          notify.failed(error, t.album.notUndone, {
            retry: () => void undo(undoIds.slice(i)),
          })
          return false
        }
        forgetRemoval(spaceId, undoId)
        refusal = error
      }
    if (refusal) notify.failed(refusal, t.album.notUndone)
    return true
  }

  /** `title`: what the page calls the album, also without a `name`. `pictures`: how many go, null: nobody knows. */
  const takeOffAlbum = async (
    album: PictureAlbumDto,
    about: { title: string; name: string | null; pictures: number | null }
  ) => {
    const { title, name, pictures } = about
    try {
      const { undoId } = await removeAlbum({
        sid: spaceId,
        albumId: album.id,
      }).unwrap()
      rememberRemoval(spaceId, {
        undoId,
        albumId: album.id,
        name: title,
        pictures,
        isAlbum: true,
      })
      notify.undo(t.album.removed({ name }), () => void undo([undoId]))
    } catch (error) {
      notify.failed(error, t.album.notRemoved, {
        retry: () => void takeOffAlbum(album, about),
      })
    }
  }

  const takeOffPicture = async (
    album: PictureAlbumDto,
    driveId: string,
    { title }: { title: string }
  ) => {
    try {
      const { undoId } = await removePicture({
        sid: spaceId,
        albumId: album.id,
        driveId,
      }).unwrap()
      rememberRemoval(spaceId, {
        undoId,
        albumId: album.id,
        name: title,
        pictures: 1,
        isAlbum: false,
      })
      notify.undo(t.album.pictureRemoved, () => void undo([undoId]))
    } catch (error) {
      notify.failed(error, t.album.pictureNotRemoved)
    }
  }

  /** Out of every album and list of the show. For what lies in a folder, and for what is being sorted. */
  const hidePicture = async (
    driveId: string,
    about: {
      /** What it was removed from, for the rows of "Just removed". */
      from: string
      title: string
    }
  ) => {
    try {
      await setHidden(driveId, true)
      dispatch(dropPicture(spaceId, driveId))
      const undoId = HIDDEN + driveId
      rememberRemoval(spaceId, {
        undoId,
        albumId: about.from,
        name: about.title,
        pictures: 1,
        isAlbum: false,
      })
      notify.undo(t.album.pictureRemoved, () => void undo([undoId]))
    } catch (error) {
      notify.failed(error, t.album.pictureNotRemoved)
    }
  }

  return {
    takeOffAlbum,
    takeOffPicture,
    hidePicture,
    undo,
    isUndoing: isUndoing || isHiding,
  }
}
