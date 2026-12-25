import { Bookmark, Download, Share, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"

import { useKeepBackstageMutation } from "@/app/api/endpoints/backstage"
import { useSession } from "@/app/session/use-session"
import { inWords } from "@/contracts/problems"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import {
  flush,
  followed,
  onAnswer,
  sendAgain,
} from "@/features/backstage/queue"
import { fileOf, takeFiles } from "@/features/backstage/take"
import type { BackstagePicture } from "@/features/backstage/use-backstage"
import { useRemove } from "@/features/backstage/use-remove"
import { IconButton } from "@/features/pictures/icon-button"
import { canShareFiles } from "@/features/pictures/picture-file"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The bin over a picture. Everybody in the show may use it; for a picture of somebody else one question says so. */
export function RemoveBackstage({
  picture,
  canManage,
}: {
  picture: BackstagePicture
  canManage: boolean
}) {
  const { backstageAlbum: t } = useTexts("pictures")
  const [isAsking, setAsking] = useState(false)
  const { remove, isRemoving } = useRemove(picture)
  return (
    <>
      <IconButton
        label={t.remove}
        isOff={isRemoving}
        onClick={() =>
          picture.isOwn || canManage ? void remove() : setAsking(true)
        }
      >
        <Trash2 />
      </IconButton>
      <ConfirmDialog
        dark
        destructive
        open={isAsking}
        onOpenChange={setAsking}
        title={t.removeQuestion}
        description={t.removeWhy}
        cancelLabel={t.removeNot}
        confirmLabel={t.removeYes}
        onConfirm={() => {
          setAsking(false)
          void remove()
        }}
      />
    </>
  )
}

/** Shares the picture on a phone, and downloads it elsewhere. */
export function TakeBackstage({ picture }: { picture: BackstagePicture }) {
  const { pictures, backstageAlbum: t } = useTexts("pictures")
  const { timeZone } = useFormat()
  const [ready, setReady] = useState<{ id: string; file: File } | null>(null)
  const { id } = picture
  // Before the tap: a phone shares only what is there at the moment of the tap.
  useEffect(() => {
    let isWanted = true
    fileOf(picture, timeZone).then(
      (file) => isWanted && setReady({ id, file }),
      () => undefined
    )
    return () => {
      isWanted = false
    }
  }, [picture, id, timeZone])

  const shares = canShareFiles()
  const take = async () => {
    try {
      const file =
        ready?.id === id ? ready.file : await fileOf(picture, timeZone)
      await takeFiles([file])
      if (picture.isSmallOnly) notify.line(t.tookSmall)
    } catch {
      notify.error(shares ? t.notShared : t.notDownloaded)
    }
  }
  return (
    <IconButton
      label={shares ? pictures.dock.share : pictures.dock.download}
      onClick={() => void take()}
    >
      {shares ? <Share /> : <Download />}
    </IconButton>
  )
}

/** Over the row at the bottom. For whoever runs nothing only under a picture that was refused. */
export const BackstageChoice = ({ picture }: { picture: BackstagePicture }) =>
  picture.is === "refused" ? (
    <SendAgain key={picture.id} picture={picture} />
  ) : (
    <KeepBackstage key={picture.id} picture={picture} />
  )

/** What the last try said. The button is gone while the next one runs, so it cannot remember that. */
let closeRefusal: (() => void) | undefined

/** Under one that the server has refused: what was in the way can be gone. */
function SendAgain({
  picture: { id, because },
}: {
  picture: BackstagePicture
}) {
  const t = useTexts("pictures")
  const userId = useSession().me?.user.id
  if (because?.reason === "backstage/not-a-picture") return <NoChoice />
  const send = async () => {
    if (!userId) return
    closeRefusal?.()
    // The same reason once more changes nothing on the screen, so both answers are said here.
    followed.add(id)
    const stop = onAnswer((one, _spaceId, now) => {
      if (one !== id) return
      if (now.is === "there") notify.success(t.backstage.sent(1))
      if (now.is === "refused")
        closeRefusal = notify.error(
          t.backstage.refused({
            why: now.because ? inWords(t.problems, now.because) : null,
          })
        )
    })
    await sendAgain(id)
    await flush(userId)
    stop()
    followed.delete(id)
  }
  return (
    <Button
      variant="outline"
      onClick={() => void send()}
      className="mx-auto flex min-h-11"
    >
      {t.common.retry}
    </Button>
  )
}

/** As high as a button: the picture must not move from one to the next. */
const NoChoice = () => <div className="min-h-11" />

/** For admins: this picture stays when the others go. */
function KeepBackstage({ picture }: { picture: BackstagePicture }) {
  const t = useTexts("pictures")
  const words = t.backstageAlbum
  const [keep, { isLoading, originalArgs }] = useKeepBackstageMutation()
  const { id, spaceId } = picture
  const isKept =
    isLoading && originalArgs?.id === id ? originalArgs.isKept : picture.isKept
  const set = async (next: boolean, isUndo = false) => {
    try {
      await keep({ sid: spaceId, id, isKept: next }).unwrap()
      if (!isUndo)
        notify.undo(
          next ? words.keptNow : words.keptNot,
          () => void set(!next, true)
        )
    } catch (error) {
      notify.failed(error, t.common.notSaved, {
        retry: () => void set(next, isUndo),
      })
    }
  }
  if (picture.is !== "here") return <NoChoice />
  return (
    <Button
      variant="outline"
      aria-pressed={isKept}
      onClick={() => {
        if (!isLoading) void set(!isKept)
      }}
      className="mx-auto flex min-h-11 aria-pressed:border-transparent aria-pressed:bg-secondary"
    >
      <Bookmark
        data-icon="inline-start"
        aria-hidden="true"
        className={isKept ? "fill-current text-ink-text" : undefined}
      />
      {isKept ? words.keeping : words.keep}
    </Button>
  )
}
