import { useEffect, useId, useRef, useState } from "react"

import { useAddPicturesMutation } from "@/app/api/endpoints/pictures"
import { CloseOnBack } from "@/components/shared/close-on-back"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type {
  PictureAlbumDto,
  PicturesChangedDto,
  ShowPicturesDto,
} from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { drivePage } from "@/contracts/links"
import { discardDraft, readDraft, writeDraft } from "@/hooks/use-draft"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { HowToShare } from "@/pages/show/pictures/how-to-share"
import { keyOfAlbum, readPaste, type Paste } from "@/pages/show/pictures/paste"
import {
  recentRemovals,
  removedRows,
  type RemovedRow,
} from "@/pages/show/pictures/recent-removals"
import { titleOfAlbum } from "@/pages/show/pictures/use-album-pictures"
import { useTakeOff } from "@/pages/show/pictures/use-take-off"
import { useTexts } from "@/texts"

interface Draft {
  text: string
  names: Record<string, string>
}

/** Adds albums by their links. What went wrong afterwards the page says, beside the pictures. */
export default function AddPicturesSheet({
  spaceId,
  shelf,
  into,
  isIntoGone,
  isOver,
  isToSort,
  open,
  onOpenChange,
  finalFocus,
  onChoosePhone,
  onAdded,
}: {
  spaceId: string
  /** What is there already. */
  shelf: ShowPicturesDto
  /** The album that single pictures go into. null: they become one of their own. */
  into: PictureAlbumDto | null
  /** Somebody has removed that album meanwhile. */
  isIntoGone: boolean
  /** The show is over: then it is most often about the photos of it. */
  isOver: boolean
  /** They come from the sheet for sorting, on a server that cannot look into folders. The steps are repeated here. */
  isToSort: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where the focus goes on closing, see ResponsiveDialog. */
  finalFocus: () => HTMLElement | null | false
  /** Pictures from this device go to "Backstage". Missing: nobody adds any there now. */
  onChoosePhone?: () => void
  onAdded: (changed: PicturesChangedDto) => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.sheet
  const format = useFormat()
  const { albums, listsFolders } = shelf
  const ids = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const draftKey = `add-pictures-${spaceId}${into ? `-${into.id}` : ""}`
  const [{ text, names }, setDraft] = useState<Draft>(
    () => readDraft<Draft>(draftKey) ?? { text: "", names: {} }
  )
  const [isDone, setDone] = useState(false)
  useEffect(() => {
    if (isDone || text === "") discardDraft(draftKey)
    else writeDraft(draftKey, { text, names } satisfies Draft)
  }, [draftKey, text, names, isDone])
  const [failure, setFailure] = useState<unknown>(null)
  const [addPictures, { isLoading }] = useAddPicturesMutation()

  const paste = readPaste(text, { albums, into, listsFolders })
  const suggested =
    isOver &&
    paste.albums.length === 1 &&
    !albums.some(({ name }) => name === words.photosOfShow)
      ? words.photosOfShow
      : ""
  const nameOf = (key: string) => names[key] ?? suggested
  const canAdd = paste.links.length > 0 && paste.tooMany === null && !isIntoGone

  const submit = async () => {
    setFailure(null)
    try {
      const changed = await addPictures({
        sid: spaceId,
        body: {
          links: paste.links.map(drivePage),
          names: paste.albums.map((album) => {
            const key = keyOfAlbum(album)
            return paste.names.some((one) => one.key === key) ? nameOf(key) : ""
          }),
          albumId: into?.id,
        },
      }).unwrap()
      setDone(true)
      onAdded(changed)
      onOpenChange(false)
    } catch (error) {
      if (!notify.refused(error, words.failed)) setFailure(error)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={into ? t.pictures.album.addHere : t.pictures.add}
      initialFocus={() => field.current}
      finalFocus={finalFocus}
      footer={
        <div className="dialog-buttons w-full">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t.common.cancel}
          </Button>
          <PendingButton
            pending={isLoading}
            pendingLabel={t.common.adding}
            blocked={!canAdd}
            onClick={() => void submit()}
          >
            {t.common.add}
          </PendingButton>
        </div>
      }
    >
      {open && <CloseOnBack onBack={() => onOpenChange(false)} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <JustRemoved
          spaceId={spaceId}
          onUndone={() => field.current?.focus()}
        />
        <div className="grid gap-2">
          <Label htmlFor={`${ids}-links`}>{words.link}</Label>
          <Textarea
            ref={field}
            id={`${ids}-links`}
            rows={3}
            value={text}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-describedby={`${ids}-hint ${ids}-found`}
            // A paste of hundreds of links would push everything else out of the sheet.
            className="max-h-40 min-h-22 break-all"
            onChange={({ target }) =>
              setDraft((now) => ({ ...now, text: target.value }))
            }
          />
          <p
            id={`${ids}-hint`}
            className="text-sm text-pretty text-muted-foreground"
          >
            {isToSort ? t.sort.sheet.noKeyHere : words.linkHint}
          </p>
          <div
            id={`${ids}-found`}
            role="status"
            className="grid gap-1.5 text-sm text-pretty empty:hidden"
          >
            <Found
              paste={paste}
              listsFolders={listsFolders}
              into={into && titleOfAlbum(t, format, into, null, shelf)}
            />
          </div>
          {isIntoGone && (
            <p role="alert" className="text-sm text-destructive-text">
              {t.problems["album/gone"]}
            </p>
          )}
          {failure !== null && (
            <p role="alert" className="text-sm text-destructive-text">
              {problemMessage(failure, words.failed)}
            </p>
          )}
          <HowToShare then="paste" />
        </div>
        {paste.names.map(({ key, at, pictures }) => (
          <div key={key} className="grid gap-2">
            <Label htmlFor={`${ids}-${key}`} className="leading-snug">
              {paste.names.length === 1 && paste.albums.length === 1
                ? words.name
                : words.nameOf({ at, pictures })}
            </Label>
            <Input
              id={`${ids}-${key}`}
              value={nameOf(key)}
              maxLength={LIMITS.nameMax}
              placeholder={words.nameLike}
              onChange={({ target }) =>
                setDraft((now) => ({
                  ...now,
                  names: { ...now.names, [key]: target.value },
                }))
              }
            />
          </div>
        ))}
        <p className="text-sm text-pretty text-muted-foreground">
          {words.people}
        </p>
        {!into && !isToSort && onChoosePhone && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-4">
            <p className="min-w-0 flex-1 basis-48 text-sm text-pretty">
              {words.phone}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onChoosePhone}
            >
              {t.backstage.choose}
            </Button>
          </div>
        )}
      </div>
    </ResponsiveDialog>
  )
}

/** What the pasted text comes to. Only too many of them stop anybody. */
function Found({
  paste,
  listsFolders,
  into,
}: {
  paste: Paste
  listsFolders: boolean
  /** The name of the album that single pictures go into. */
  into: string | null
}) {
  const t = useTexts("pictures")
  const words = t.pictures.sheet
  const { folders, pictures, albums, leftOut } = paste
  const also = [
    paste.hasNoLink && words.noLink,
    folders > 0 && !listsFolders && words.noKey(folders),
    paste.unclear > 0 && words.unclear(paste.unclear),
    paste.foldersKnown > 0 && words.foldersKnown(paste.foldersKnown),
    paste.picturesKnown > 0 && words.picturesKnown(paste.picturesKnown),
    leftOut.length > 0 && words.leftOut(leftOut.map(startOf)),
    paste.hasGooglePhotos && t.problems["link/google-photos"],
  ].filter((line) => line !== false)
  return (
    <>
      {albums.length > 0 && (
        <p className="font-semibold">
          {into
            ? words.foundInto({ folders, pictures, name: into })
            : words.found({ folders, pictures, albums: albums.length })}
        </p>
      )}
      {paste.tooMany && (
        <p className="text-destructive-text">
          {paste.tooMany === "pictures"
            ? t.problems["picture/max"]({ max: LIMITS.picturesPerAlbum })
            : t.problems["album/max"]({ max: LIMITS.albumsPerShow })}
        </p>
      )}
      {also.map((line) => (
        <p key={line} className="wrap-anywhere text-muted-foreground">
          {line}
        </p>
      ))}
    </>
  )
}

/** Enough of an address to find it again in a long paste. */
const startOf = (link: string): string => {
  const address = link.replace(/^https?:\/\/(www\.)?/, "")
  return address.length > 40 ? `${address.slice(0, 40)}…` : address
}

const ROWS = 3

/** The way back when the toast with "Undo" is gone. As in the sheet for adding people. */
function JustRemoved({
  spaceId,
  onUndone,
}: {
  spaceId: string
  onUndone: () => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.sheet
  const { undo, isUndoing } = useTakeOff(spaceId)
  const [undoing, setUndoing] = useState<string | null>(null)
  const [showsAll, setShowsAll] = useState(false)
  const rows = removedRows(recentRemovals(spaceId))
  if (rows.length === 0) return null

  const whatOf = ({ name, pictures, isAlbum }: RemovedRow) =>
    isAlbum || pictures === null
      ? words.removedAlbum({ name, pictures })
      : words.removedPictures({ name, pictures })
  const bringBack = async (row: RemovedRow) => {
    setUndoing(row.albumId)
    if (await undo(row.undoIds)) onUndone()
    setUndoing(null)
  }
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">{words.justRemoved}</h3>
      <ul className="divide-y">
        {rows.slice(0, showsAll ? undefined : ROWS).map((row) => (
          <li
            key={row.albumId}
            className="flex min-h-12 items-center justify-between gap-3 py-1.5 text-sm"
          >
            <span className="min-w-0 wrap-anywhere">{whatOf(row)}</span>
            <PendingButton
              variant="outline"
              size="sm"
              pending={undoing === row.albumId}
              blocked={isUndoing}
              pendingLabel={t.common.undo}
              aria-label={words.undoOf({ what: whatOf(row) })}
              onClick={() => void bringBack(row)}
            >
              {t.common.undo}
            </PendingButton>
          </li>
        ))}
      </ul>
      {rows.length > ROWS && !showsAll && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3"
          onClick={() => setShowsAll(true)}
        >
          {words.showMore}
        </Button>
      )}
    </section>
  )
}
