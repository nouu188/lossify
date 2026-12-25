import { ExternalLink, Folder } from "lucide-react"
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"

import { useLookAgainMutation } from "@/app/api/endpoints/picture-sort"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type {
  DriveFolderDto,
  PictureAlbumDto,
  PictureSortDto,
  ShowPicturesDto,
} from "@/contracts/api"
import { SORT } from "@/contracts/constants"
import { drivePage, type DriveRef } from "@/contracts/links"
import { useFormat } from "@/hooks/use-format"
import { useOnline } from "@/hooks/use-online"
import { BY_TAB } from "@/hooks/use-view-params"
import { pageOf } from "@/features/pictures/drive-page"
import { chatLinks } from "@/lib/chat-links"
import { buildPicturesMessage } from "@/lib/chat-messages"
import { cn } from "@/lib/utils"
import { AlbumMenu } from "@/pages/show/pictures/album-menu"
import { DriveFrame } from "@/pages/show/pictures/drive-frame"
import { HowToShare } from "@/pages/show/pictures/how-to-share"
import { NotLoaded } from "@/pages/show/pictures/not-loaded"
import {
  GreySquares,
  PictureGrid,
  type Loaded,
} from "@/pages/show/pictures/picture-grid"
import { canBeSeen } from "@/pages/show/pictures/probe"
import { RenameAlbum } from "@/pages/show/pictures/rename-album"
import {
  nameOfAlbum,
  titleOfAlbum,
  useAlbumPictures,
} from "@/pages/show/pictures/use-album-pictures"
import type { Watch } from "@/pages/show/pictures/use-nearness"
import { useTakeOff } from "@/pages/show/pictures/use-take-off"
import { useTexts } from "@/texts"

/** What each album shows while there are several. */
export const FIRST = 12

const folderPage = ({ driveId, resourceKey }: DriveRef) =>
  drivePage({ kind: "folder", driveId, resourceKey })

/** One album: its name, what is in it, its pictures. */
export function AlbumSection({
  spaceId,
  showName,
  album,
  shelf,
  canManage,
  admins,
  isWhole,
  box,
  mayAsk,
  watch,
  round,
  onNear,
  onAnswered,
  onAddHere,
  sort,
  onSort,
  onRemoved,
}: {
  spaceId: string
  showName: string
  album: PictureAlbumDto
  /** All albums of the show. */
  shelf: ShowPicturesDto
  canManage: boolean
  /** Whom a member can ask. */
  admins: string[]
  /** All of its pictures, not only the first ones. */
  isWhole: boolean
  /** What became of the pictures that somebody just added here. */
  box?: ReactNode
  /** It is this folder's turn to be looked up. */
  mayAsk: boolean
  watch: Watch
  /** Another one looks again at what did not work. */
  round: number
  onNear: (albumId: string, isNear: boolean) => void
  onAnswered: (albumId: string) => void
  onAddHere: (album: PictureAlbumDto) => void
  /** Sorting the pictures of the show together. null: nobody has asked for it. */
  sort: PictureSortDto | null
  /** The pictures of this album too. */
  onSort: () => void
  onRemoved: (albumId: string) => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.album
  const format = useFormat()
  const { listsFolders } = shelf
  /** Without a name of its own it needs no heading. */
  const isOnly = shelf.albums.length === 1
  const { status, pictures, folders, folderName, more, isAsking, lookAgain } =
    useAlbumPictures(spaceId, album, { listsFolders, skip: !mayAsk })
  const { takeOffAlbum } = useTakeOff(spaceId)
  const section = useRef<HTMLElement>(null)
  const [isRenaming, setRenaming] = useState(false)

  const isNear = useRef(false)
  const near = useEffectEvent((now: boolean) => {
    isNear.current = now
    onNear(album.id, now)
  })
  useEffect(() => {
    if (section.current) return watch(section.current, (now) => near(now))
  }, [watch])
  // Known from before is not answered: it has its turn like the others, and may be asked for again then.
  const isAnswered =
    status !== "looking" &&
    (!listsFolders || !album.folder || (mayAsk && !isAsking))
  const answered = useEffectEvent(() => onAnswered(album.id))
  useEffect(() => {
    if (!isAnswered) return
    // Whether it is asked for again shows a moment after its turn has come.
    const timer = setTimeout(() => answered())
    return () => clearTimeout(timer)
  }, [isAnswered])

  // Every picture that was asked for failed: the album is closed, whatever the server knows of it.
  const [shutAt, setShutAt] = useState<number | null>(null)
  const isShut = shutAt === pictures.length && status === "pictures"
  const [failed, setFailed] = useState(0)
  const [isProbing, setProbing] = useState(false)
  const count = pictures.length
  const onLoaded = useCallback(
    (loaded: Loaded) => {
      setFailed(loaded.failed)
      if (loaded.isClosed) setShutAt(count)
    },
    [count]
  )
  const probe = async () => {
    setProbing(true)
    if (await canBeSeen(pictures.map(({ driveId }) => driveId))) setShutAt(null)
    setProbing(false)
  }
  const isInSort = sort?.albumIds.includes(album.id) ?? false
  const [lookForSort] = useLookAgainMutation()
  /** `isAskedFor`: somebody pressed "Try again". Otherwise they came back to the page. */
  const look = (isAskedFor: boolean) => {
    lookAgain({ onlyOld: !isAskedFor })
    if (isShut) void probe()
    // The same folder waits for the same thing there.
    if (isAskedFor && isInSort && album.folder)
      void lookForSort({ sid: spaceId })
  }
  const lookLater = useEffectEvent(() => {
    if (isNear.current) look(false)
  })
  const [retries, setRetries] = useState(0)
  const seenRound = useRef(round)
  useEffect(() => {
    if (seenRound.current === round) return
    seenRound.current = round
    lookLater()
  }, [round])

  // The field goes when renaming ends, and the focus comes back to the menu it was opened from.
  const menu = useRef<HTMLButtonElement>(null)
  const [isRemoving, setRemoving] = useState(false)
  // Without a sheet in between: its button goes at once.
  const addToSort = () => {
    if (sort) menu.current?.focus({ preventScroll: true })
    onSort()
  }
  const wasRenaming = useRef(false)
  useEffect(() => {
    if (wasRenaming.current && !isRenaming) menu.current?.focus()
    wasRenaming.current = isRenaming
  }, [isRenaming])

  const isClosed = status === "closed" || isShut
  const name = nameOfAlbum(album, folderName)
  const title = titleOfAlbum(t, format, album, folderName, shelf)
  const heading = isOnly ? name : title
  const videos = pictures.filter(({ type }) => type === "video").length
  const pdfs = pictures.filter(({ type }) => type === "pdf").length
  const known = status === "pictures" ? count - videos - pdfs : null
  const shown = isWhole ? count : Math.min(count, FIRST)

  const about =
    status === "google"
      ? words.byGoogle
      : album.folder && (status !== "pictures" || count === 0)
        ? words.folder
        : words.count({ pictures: count - videos - pdfs, videos, pdfs })
  const isReadable = album.folder ? listsFolders : true
  const canSort =
    canManage &&
    !isInSort &&
    !isClosed &&
    (known !== null ? known > 0 || folders.length > 0 : !isReadable)
  /** So many that nobody wants to go through them alone. */
  const isMuch =
    (known !== null && known >= SORT.from) || more || folders.length > 0
  const hasSortButton = canSort && isReadable && isMuch
  const row = (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 text-sm",
        // Below the link the button would otherwise lie in the area of the link for a finger.
        hasSortButton ? "gap-y-3" : "gap-y-0.5"
      )}
    >
      <p className="text-pretty text-muted-foreground">{about}</p>
      {album.folder && (
        <DriveLinkText href={folderPage(album.folder)}>
          {words.open}
        </DriveLinkText>
      )}
      {/* There is no picture to press that would lead there, and its rights can only be changed in Drive. */}
      {canManage && isShut && !album.folder && (
        <DriveLinkText href={pageOf(pictures[0])}>
          {count === 1 ? words.open : words.openFirst}
        </DriveLinkText>
      )}
      {hasSortButton && (
        <Button variant="outline" size="sm" onClick={addToSort}>
          {t.sort.together}
        </Button>
      )}
    </div>
  )
  const remove = () => {
    onRemoved(album.id)
    void takeOffAlbum(album, {
      title,
      name,
      pictures: album.folder ? null : count,
    })
  }
  const actions = canManage && (
    <AlbumMenu
      ref={menu}
      // The field needs the room on a phone.
      className={cn(isRenaming && "invisible absolute right-0")}
      title={title}
      message={buildPicturesMessage(t, {
        showName,
        album: { name, pictures: known },
        link: chatLinks.pictures(spaceId, isOnly ? undefined : album.id),
      })}
      isListed={album.folder !== null && listsFolders}
      onAddHere={album.folder ? undefined : () => onAddHere(album)}
      onRename={() => setRenaming(true)}
      onSort={canSort && !hasSortButton ? onSort : undefined}
      onRemove={() =>
        // What the others have chosen from it goes along.
        isInSort && sort!.seen > 0 ? setRemoving(true) : remove()
      }
    />
  )
  const retry = (
    <PendingButton
      variant="outline"
      size="sm"
      pending={isAsking || isProbing}
      pendingLabel={t.common.loading}
      onClick={() => look(true)}
    >
      {t.common.retry}
    </PendingButton>
  )

  const content = (): ReactNode => {
    if (isClosed)
      return (
        <div className="rounded-lg bg-muted p-4 text-sm">
          <p className="max-w-prose text-pretty">
            {canManage
              ? words.closedForAdmins
              : words.closed({ names: admins })}
          </p>
          {canManage ? (
            <HowToShare
              then="retry"
              variant="outline"
              beside={retry}
              className="mt-3"
            />
          ) : (
            <div className="mt-3">{retry}</div>
          )}
        </div>
      )
    if (status === "looking")
      return (
        <div role="status">
          <span className="sr-only">{words.loading}</span>
          <GreySquares count={FIRST} />
          {/* The room of "See all": most folders have more pictures than that. */}
          <div className="mt-3 h-8" />
        </div>
      )
    if (status === "offline")
      return <p className="text-sm text-muted-foreground">{words.offline}</p>
    if (status === "google" && album.folder)
      return (
        <GoogleView key={retries} folder={album.folder} name={title}>
          {canManage && (
            <HowToShare label={words.noPictures} then="retry" className="mt-2">
              <Button
                variant="outline"
                size="sm"
                className="justify-self-start"
                onClick={() => {
                  look(true)
                  setRetries(retries + 1)
                }}
              >
                {t.common.retry}
              </Button>
            </HowToShare>
          )}
        </GoogleView>
      )
    return (
      <>
        {folders.length > 0 && <Subfolders folders={folders} />}
        {count > 0 && (
          <PictureGrid
            spaceId={spaceId}
            from={{ albumId: album.id }}
            pictures={pictures}
            shown={shown}
            round={round + retries}
            onLoaded={onLoaded}
          />
        )}
        {count === 0 && folders.length === 0 && (
          <p className="text-sm text-pretty text-muted-foreground">
            {words.empty}
            {canManage && ` ${words.emptyForAdmins}`}
          </p>
        )}
        <NotLoaded pictures={failed} onRetry={() => setRetries(retries + 1)} />
        {shown < count && (
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            nativeButton={false}
            render={
              <Link
                to={{ search: `?album=${album.id}` }}
                state={BY_TAB}
                preventScrollReset
              />
            }
          >
            {words.seeAll({ pictures: videos + pdfs > 0 ? null : count })}
          </Button>
        )}
        {shown === count && more && album.folder && (
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 text-sm">
            <p className="text-muted-foreground">{words.more}</p>
            <DriveLinkText href={folderPage(album.folder)}>
              {words.open}
            </DriveLinkText>
          </div>
        )}
      </>
    )
  }

  return (
    <section ref={section} aria-label={title}>
      <div className="relative flex min-h-8 items-center justify-between gap-3">
        {isRenaming ? (
          <RenameAlbum
            spaceId={spaceId}
            album={album}
            onDone={() => setRenaming(false)}
          />
        ) : heading ? (
          <h3 className="min-w-0 text-lg leading-snug font-semibold wrap-anywhere">
            {heading}
          </h3>
        ) : (
          row
        )}
        {actions}
      </div>
      {(heading || isRenaming) && (
        <div className={cn("flex", isRenaming ? "mt-2" : "mt-0.5")}>{row}</div>
      )}
      {box}
      <div className="mt-3">{content()}</div>
      <ConfirmDialog
        open={isRemoving}
        onOpenChange={setRemoving}
        title={t.sort.removeAlbum.question({ name: title })}
        description={t.sort.removeAlbum.why}
        confirmLabel={t.sort.removeAlbum.action}
        cancelLabel={t.sort.removeAlbum.keep}
        onConfirm={() => {
          setRemoving(false)
          remove()
        }}
      />
    </section>
  )
}

function DriveLinkText({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      // Higher for a finger than it looks, so that the row does not grow.
      className="relative inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 before:absolute before:-inset-x-1 before:-inset-y-3"
    >
      {children}
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  )
}

/** Folders inside the folder open in Drive. An admin can add one as an album of its own. */
function Subfolders({ folders }: { folders: DriveFolderDto[] }) {
  const { pictures: t } = useTexts("pictures")
  return (
    <ul className="divide-y border-y not-last:mb-3">
      {folders.map((folder) => (
        <li key={folder.driveId}>
          <a
            href={folderPage(folder)}
            target="_blank"
            rel="noreferrer"
            aria-label={`${folder.name}, ${t.album.opensDrive}`}
            className="flex min-h-12 items-center gap-3 py-2 text-sm font-medium hover:bg-muted/50"
          >
            <Folder
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 wrap-anywhere">{folder.name}</span>
            <ExternalLink
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** A frame without a connection stays an error page for ever, so it waits for one. One that is there stays. */
function GoogleView({
  folder,
  name,
  children,
}: {
  folder: DriveRef
  name: string
  children: ReactNode
}) {
  const { pictures: t } = useTexts("pictures")
  const isOnline = useOnline()
  const [hasFrame, setHasFrame] = useState(isOnline)
  if (isOnline && !hasFrame) setHasFrame(true)
  if (!hasFrame)
    return <p className="text-sm text-muted-foreground">{t.album.offline}</p>
  return (
    <>
      <DriveFrame folder={folder} name={name} />
      {children}
    </>
  )
}
