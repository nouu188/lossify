import { Download, ExternalLink, Share } from "lucide-react"
import { useEffect, useState } from "react"

import { openInDrive, pageOf } from "@/features/pictures/drive-page"
import { IconButton } from "@/features/pictures/icon-button"
import {
  canShareFiles,
  download,
  pictureFile,
} from "@/features/pictures/picture-file"
import { notify } from "@/lib/notify"
import type { Picture } from "@/pages/show/pictures/use-album-pictures"
import { useTexts } from "@/texts"

/** Shares the picture on a phone and downloads it elsewhere. What is only a still picture here opens in Google Drive. */
export function TakeAlong({
  picture,
  name,
  isHere,
  isSheet = false,
  onOriginal,
}: {
  picture: Picture
  /** What the file is called. */
  name: string
  /** It is on the screen, so the browser has it. */
  isHere: boolean
  /** Sheet music may have more pages. */
  isSheet?: boolean
  /** On a computer this takes the file as the camera made it. */
  onOriginal?: () => void
}) {
  const { pictures: t, music, sort } = useTexts("pictures")
  const { driveId, type } = picture
  const isStill = isSheet || type === "video" || type === "pdf"
  const [ready, setReady] = useState<{ id: string; file: File } | null>(null)
  const file = ready?.id === driveId ? ready.file : null

  // Before the tap: a phone shares only what is there at the moment of the tap.
  useEffect(() => {
    if (isStill || !isHere || onOriginal) return
    let isWanted = true
    pictureFile(driveId, name).then(
      (file) => isWanted && setReady({ id: driveId, file }),
      () => undefined
    )
    return () => {
      isWanted = false
    }
  }, [driveId, name, isHere, isStill, onOriginal])

  if (isStill) {
    const label = isSheet
      ? music.openWholeSheet
      : type === "video"
        ? t.dock.openVideo
        : t.dock.openPdf
    return (
      <IconButton
        label={label}
        nativeButton={false}
        render={<a href={pageOf(picture)} target="_blank" rel="noreferrer" />}
      >
        <ExternalLink />
      </IconButton>
    )
  }

  if (onOriginal)
    return (
      <IconButton label={sort.full.original} onClick={onOriginal}>
        <Download />
      </IconButton>
    )

  const shares = canShareFiles()
  const take = async () => {
    try {
      const taken = file ?? (await pictureFile(driveId, name))
      if (shares) await navigator.share({ files: [taken] })
      else download(taken)
    } catch (error) {
      // Closing the phone's window is an answer too.
      if ((error as Error).name === "AbortError") return
      notify.error(shares ? t.dock.notShared : t.dock.notDownloaded, {
        instead: { label: t.album.open, run: () => openInDrive(picture) },
      })
    }
  }
  return (
    <IconButton
      label={shares ? t.dock.share : t.dock.download}
      onClick={() => void take()}
    >
      {shares ? <Share /> : <Download />}
    </IconButton>
  )
}
