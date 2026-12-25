import { useEffect, useEffectEvent, useState, type RefObject } from "react"

import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { PictureAlbumDto, ShowPicturesDto } from "@/contracts/api"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { chatLinks } from "@/lib/chat-links"
import { buildPicturesMessage } from "@/lib/chat-messages"
import { cn } from "@/lib/utils"
import type { Added } from "@/pages/show/pictures/added"
import { HowToShare } from "@/pages/show/pictures/how-to-share"
import { canBeSeen } from "@/pages/show/pictures/probe"
import {
  nameOfAlbum,
  useAlbumPictures,
} from "@/pages/show/pictures/use-album-pictures"
import { useTakeOff } from "@/pages/show/pictures/use-take-off"
import type { useTurns } from "@/pages/show/pictures/use-turns"
import { useTexts } from "@/texts"

/** The worst first: with several albums that one is what the box talks about. `inside`: only folders are in the folder. */
const LOOKS = [
  "closed",
  "google",
  "empty",
  "inside",
  "looking",
  "shown",
] as const
type LookState = (typeof LOOKS)[number]

/** Whether adding worked, for the one who did it: everybody else can only see it if the pictures are shared in Drive. */
export function AddedBox({
  box,
  spaceId,
  showName,
  added,
  parts,
  shelf,
  isSorted,
  turns: { mayAsk, onAnswered },
  round,
  onLookAgain,
  onUndone,
}: {
  /** The sheet hands the focus to it. */
  box: RefObject<HTMLDivElement | null>
  spaceId: string
  showName: string
  added: Added
  parts: Added["albums"]
  shelf: ShowPicturesDto
  /** People sort one of these albums already. Its menu asks before it takes their work away, "Undo" would not. */
  isSorted: boolean
  turns: ReturnType<typeof useTurns>
  round: number
  onLookAgain: () => void
  onUndone: () => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.added
  const { albums, listsFolders } = shelf
  const { undo, isUndoing } = useTakeOff(spaceId)
  const [seen, setSeen] = useState<Record<string, LookState>>({})
  const [folderName, setFolderName] = useState<string | null>(null)
  const states = parts.map(({ albumId }) => seen[albumId] ?? "looking")
  const is = LOOKS.find((look) => states.includes(look)) ?? "looking"

  const isLooking = is === "looking"
  const isLate = useDelayedPending(isLooking) && isLooking

  // Somebody adds from an album further down the page, and this may stand at the top. It comes before the sheet has gone
  // or after it: then nobody else brings the focus here.
  const isFromAlbum = added.from !== null
  useEffect(() => {
    if (isFromAlbum) box.current?.focus()
  }, [isFromAlbum, box])

  const albumOf = (albumId: string) => albums.find(({ id }) => id === albumId)
  const [only] = parts
  const album = parts.length === 1 ? albumOf(only.albumId) : undefined
  /** An album of which nothing can be seen says itself how to share it, right below. */
  const isSaidBelow = parts.every(
    ({ albumId, driveIds }) =>
      seen[albumId] !== "closed" ||
      driveIds === null ||
      driveIds.length === albumOf(albumId)?.files.length
  )
  const message = buildPicturesMessage(t, {
    showName,
    album: album
      ? {
          name: nameOfAlbum(album, folderName),
          pictures: only.driveIds?.length ?? null,
        }
      : null,
    link: chatLinks.pictures(
      spaceId,
      album && albums.length > 1 ? album.id : undefined
    ),
  })

  const title =
    is === "closed"
      ? words.closed
      : is === "shown"
        ? words.pictures
        : words.link
  const text = {
    closed: null,
    google: words.tellOnceSeen,
    empty: `${t.pictures.album.empty} ${t.pictures.album.emptyForAdmins}`,
    inside: words.inside,
    looking: words.tell,
    shown: words.tell,
  }[is]
  const hasHelp = is === "closed" && !isSaidBelow
  const hasMessage = is !== "closed" && is !== "empty"
  const undoButton = !isSorted && (
    <PendingButton
      variant="ghost"
      size="sm"
      // Alone it begins where the words begin.
      className={cn(!hasHelp && !hasMessage && "-ml-3")}
      pending={isUndoing}
      pendingLabel={t.common.undo}
      onClick={() =>
        void undo([added.undoId]).then((done) => done && onUndone())
      }
    >
      {t.common.undo}
    </PendingButton>
  )

  return (
    <div
      ref={box}
      tabIndex={-1}
      onFocus={({ target, currentTarget }) => {
        if (target === currentTarget)
          target.scrollIntoView({ block: "nearest" })
      }}
      className="mt-4 rounded-lg bg-muted p-4 text-sm outline-none"
    >
      <div role="status">
        <p className="font-semibold">{title}</p>
        {text && (
          <div className="mt-0.5 grid max-w-prose text-pretty text-muted-foreground">
            {/* Its place is kept until it is known what to say, so that nothing below jumps. */}
            <p
              className={cn(
                "col-start-1 row-start-1",
                isLooking && "invisible"
              )}
            >
              {text}
            </p>
            {isLate && (
              <p className="col-start-1 row-start-1">
                {t.pictures.album.loading}
              </p>
            )}
          </div>
        )}
      </div>
      {hasHelp ? (
        <HowToShare
          then="retry"
          variant="outline"
          beside={undoButton}
          className="mt-3"
        >
          <Button
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              setSeen({})
              onLookAgain()
            }}
          >
            {t.common.retry}
          </Button>
        </HowToShare>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {hasMessage && (
            <CopyButton
              what={t.shared.send.pictures}
              text={message}
              className={isLooking ? "invisible" : undefined}
            />
          )}
          {undoButton}
        </div>
      )}
      {parts.map(({ albumId, driveIds }) => (
        <Look
          key={albumId}
          spaceId={spaceId}
          album={albumOf(albumId)}
          driveIds={driveIds}
          listsFolders={listsFolders}
          mayAsk={mayAsk.includes(albumId)}
          round={round}
          onSeen={(state, name) => {
            if (state !== "looking") onAnswered(albumId)
            setSeen((now) => ({ ...now, [albumId]: state }))
            setFolderName(name)
            // The squares below may have given up a moment ago.
            if (state === "shown" && seen[albumId] === "closed") onLookAgain()
          }}
        />
      ))}
    </div>
  )
}

/** Google can be slow to open a folder that was shared a moment ago. */
const AGAIN_MS = 3000

/** Draws nothing: looks whether the new pictures of an album can be seen by everybody. */
function Look({
  spaceId,
  album,
  driveIds,
  listsFolders,
  mayAsk,
  round,
  onSeen,
}: {
  spaceId: string
  album: PictureAlbumDto | undefined
  driveIds: string[] | null
  listsFolders: boolean
  /** It is this folder's turn to be looked up. */
  mayAsk: boolean
  round: number
  onSeen: (state: LookState, folderName: string | null) => void
}) {
  const { status, pictures, folders, folderName } = useAlbumPictures(
    spaceId,
    album,
    { listsFolders, skip: !mayAsk }
  )
  const ids = (driveIds ?? pictures.map(({ driveId }) => driveId)).slice(0, 3)
  const say = useEffectEvent((state: LookState) => onSeen(state, folderName))
  const first = ids.join(" ")
  const isInside = folders.length > 0
  useEffect(() => {
    if (status !== "pictures")
      return say(
        status === "closed" || status === "google" ? status : "looking"
      )
    if (first === "") return say(isInside ? "inside" : "empty")
    let isWanted = true
    const look = async () => {
      let isOpen = await canBeSeen(first.split(" "))
      if (!isOpen) {
        await new Promise((resolve) => setTimeout(resolve, AGAIN_MS))
        if (!isWanted) return
        isOpen = await canBeSeen(first.split(" "))
      }
      if (isWanted) say(isOpen ? "shown" : "closed")
    }
    void look()
    return () => {
      isWanted = false
    }
  }, [status, first, isInside, round])
  return null
}
