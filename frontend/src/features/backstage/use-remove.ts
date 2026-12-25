import {
  useDeleteBackstageMutation,
  useRestoreBackstageMutation,
} from "@/app/api/endpoints/backstage"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import {
  flush,
  heldOf,
  restoreHeld,
  takeBack,
} from "@/features/backstage/queue"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { refreshBackstage } from "@/features/backstage/use-sending"
import { notify } from "@/lib/notify"
import { textsNow, useTexts } from "@/texts"

/** Deleted or taken back from this page. */
const removedHere = new Set<string>()
/** The one somebody looks at is not there any more. Whoever deleted it here has read so already. */
export function sayGone(id: string) {
  if (!removedHere.has(id)) notify.line(textsNow().backstage.gone)
}

/** Deletes a picture for everybody, or takes one of the reader's own from this device. Undo stands in the toast. */
export function useRemove({ spaceId, id, is }: BackstagePicture) {
  const { backstageAlbum: t, pictures } = useTexts("pictures")
  const userId = useSession().me?.user.id
  const dispatch = useAppDispatch()
  const [remove, { isLoading }] = useDeleteBackstageMutation()
  const [restore] = useRestoreBackstageMutation()

  const undo = async () => {
    try {
      await restore({ sid: spaceId, id }).unwrap()
      notify.success(t.back)
    } catch (error) {
      notify.failed(error, pictures.album.notUndone, {
        retry: () => void undo(),
      })
    }
  }
  const run = async () => {
    removedHere.add(id)
    try {
      await remove({ sid: spaceId, id }).unwrap()
      notify.undo(t.removed, () => void undo())
    } catch (error) {
      notify.failed(error, t.notRemoved, { retry: () => void run() })
    }
  }
  const runHere = async () => {
    if (!userId) return
    const held = (await heldOf(userId)).find((one) => one.id === id)
    if (!held) return run()
    removedHere.add(id)
    await takeBack(held)
    dispatch(refreshBackstage(spaceId))
    notify.undo(t.removed, () => {
      void restoreHeld(held).then(() => flush(userId))
    })
  }
  return { remove: is === "here" ? run : runHere, isRemoving: isLoading }
}
