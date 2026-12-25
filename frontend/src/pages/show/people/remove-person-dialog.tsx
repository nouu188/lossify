import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { useLeave } from "@/hooks/use-leave"
import { lineupSongs } from "@/lib/lineup-songs"
import { memberName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import { changeContent } from "@/lib/slide-into-place"
import { FillPlaces } from "@/pages/show/people/fill-places"
import { songsByPerson } from "@/pages/show/people/people-model"
import {
  isOpen,
  placesNow,
  placesOf,
  type Place,
} from "@/pages/show/people/removal"
import {
  sayAlreadyGone,
  undoFailure,
  useRemoval,
} from "@/pages/show/people/use-removal"
import { useTexts } from "@/texts"

/**
 * Somebody drops out: first what that leaves empty, then, in the same sheet, who takes over. Undo brings everything
 * back until the first place is filled. After that every choice has its own, or places would be filled twice.
 */
export function RemovePersonDialog({
  person,
  rehearsals,
  gear,
  space,
  songs,
  members,
  meId,
  nextFocus,
  onClose,
}: {
  person: SpaceMemberDto
  /** How many rehearsals ahead they are called to. */
  rehearsals: number
  /** What they are down to bring. */
  gear: string[]
  space: SpaceDto
  songs: SongDto[]
  members: SpaceMemberDto[]
  meId: string | null
  /** Where the keyboard goes on: their row is gone by then. */
  nextFocus: () => HTMLElement | null
  onClose: () => void
}) {
  const t = useTexts("show")
  const words = t.people.remove
  const { remove, bringBack, offerUndo, isRemoving, isRestoring } =
    useRemoval(space)
  const [removed, setRemoved] = useState<{
    undoId: string | null
    toFill: Place[]
  } | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const title = useRef<HTMLSpanElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const heightBefore = useRef(0)

  const { name, memberId } = person
  const places = useMemo(
    () =>
      placesOf(
        memberId,
        songsByPerson(songs, space.lineup).get(memberId) ?? []
      ),
    [memberId, songs, space.lineup]
  )
  const lineup = useMemo(
    () => lineupSongs(space.lineup, songs),
    [songs, space.lineup]
  )
  // A list that was on its way during the removal still has them in it.
  const others = members.filter((m) => m.memberId !== memberId)
  const toFill = removed ? placesNow(removed.toFill, songs, others) : []
  const open = toFill.filter(isOpen).length
  const isUntouched = open === toFill.length
  /** Undone, or the server will not undo it: nothing is left to offer. */
  const isSettled = useRef(false)
  const isHere = useLeave(() => {
    if (removed && isUntouched && !isSettled.current)
      offerUndo(person, removed.undoId)
  })

  useLayoutEffect(() => {
    if (removed && content.current)
      changeContent(content.current, heightBefore.current)
  }, [removed])
  useEffect(() => {
    if (removed) title.current?.focus()
  }, [removed])

  const confirm = async () => {
    setFailure(null)
    heightBefore.current = content.current?.offsetHeight ?? 0
    const emptied = places.filter((p) => p.staying.length === 0 && !p.isIdea)
    try {
      const undoId = await remove(person)
      if (emptied.length > 0 && isHere.current)
        return setRemoved({ undoId, toFill: emptied })
      onClose()
      offerUndo(person, undoId)
    } catch (error) {
      if (
        sayAlreadyGone(t, error, name) ||
        notify.refused(error, words.failed({ name }))
      )
        return onClose()
      setFailure(error)
    }
  }
  const undo = async (undoId: string) => {
    setFailure(null)
    try {
      await bringBack(person, undoId)
      isSettled.current = true
      onClose()
    } catch (error) {
      if (notify.refused(error, words.undoFailed({ name })))
        isSettled.current = true
      else setFailure(error)
    }
  }
  const close = () => {
    if (!isRemoving && !isRestoring) onClose()
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(next) => !next && close()}
      step={removed ? "fill" : "ask"}
      // The press that closes a list of people would close the sheet under it too.
      disablePointerDismissal={removed !== null}
      fallbackFocus={nextFocus}
      title={
        <span ref={title} tabIndex={-1} className="outline-none">
          {removed ? (
            <>
              <span className="inline-block">{words.done({ name })}</span>{" "}
              {toFill.length > 0 && (
                <span className="inline-block">{words.toFill(open)}</span>
              )}
            </>
          ) : (
            words.question({ name, show: space.name })
          )}
        </span>
      }
      description={
        !removed
          ? words.questionWhy
          : open > 0
            ? words.fillHowTo
            : // Nobody new: their parts were removed from the songs.
              toFill.length > 0 && words.tellThem
      }
      footer={
        <div className="dialog-buttons w-full">
          {!removed ? (
            <>
              <Button variant="outline" onClick={close}>
                {words.keep}
              </Button>
              <PendingButton
                variant="destructive"
                pending={isRemoving}
                pendingLabel={words.pending}
                onClick={() => void confirm()}
              >
                {words.action}
              </PendingButton>
            </>
          ) : (
            <>
              {isUntouched && removed.undoId && (
                <PendingButton
                  variant="outline"
                  pending={isRestoring}
                  pendingLabel={words.undoing}
                  onClick={() => void undo(removed.undoId!)}
                >
                  {t.common.undo}
                </PendingButton>
              )}
              <Button data-places-done="" onClick={close}>
                {t.common.done}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div ref={content}>
        {failure !== null && (
          <p
            role="alert"
            className="mb-2 text-sm text-pretty text-destructive-text"
          >
            {/* Once they are out, only bringing them back can fail here. */}
            {removed
              ? undoFailure(t, failure, name)
              : problemMessage(failure, words.failed({ name }))}
          </p>
        )}
        {removed ? (
          <FillPlaces
            places={toFill}
            space={space}
            members={others}
            without={memberId}
            songs={lineup}
            meId={meId}
          />
        ) : (
          <Preview
            name={name}
            places={places}
            members={members}
            rehearsals={rehearsals}
            gear={gear}
          />
        )}
      </div>
    </ResponsiveDialog>
  )
}

/** What a show loses with them, the places nobody else is on first. */
function Preview({
  name,
  places,
  members,
  rehearsals,
  gear,
}: {
  name: string
  places: Place[]
  members: SpaceMemberDto[]
  rehearsals: number
  gear: string[]
}) {
  const t = useTexts("show")
  const words = t.people.remove
  const nameOf = (id: string) => memberName(t, members, id)
  const group = (heading: string, list: Place[]) =>
    list.length > 0 && (
      <section>
        <h3 className="font-semibold">{heading}</h3>
        <ul className="mt-1 grid">
          {list.map(({ song, part, staying, isIdea }) => (
            <li key={part.id} className="flex items-center gap-3 py-1.5">
              <CoverThumb cover={song.cover} size="xs" />
              <span className="min-w-0 flex-1 break-words">
                {words.place({
                  part: part.name,
                  song: song.title,
                  quiet: (word) => (
                    <span className="text-muted-foreground">{word}</span>
                  ),
                })}
                {(isIdea || staying.length > 0) && (
                  <span className="block text-sm text-muted-foreground">
                    {words.placeWhy({ staying: staying.map(nameOf), isIdea })}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    )
  return (
    <div className="grid gap-4 text-base">
      {group(
        words.leavesEmpty,
        places.filter((p) => p.staying.length === 0)
      )}
      {group(
        words.staysFilled,
        places.filter((p) => p.staying.length > 0)
      )}
      {rehearsals > 0 && <p>{words.rehearsals({ name, rehearsals })}</p>}
      {gear.length > 0 && <p>{t.gear.leaving({ name, things: gear })}</p>}
    </div>
  )
}
