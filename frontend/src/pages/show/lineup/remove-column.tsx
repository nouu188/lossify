import { useEffect, useEffectEvent, useState } from "react"

import {
  useRemovePartsMutation,
  useRestorePartsMutation,
} from "@/app/api/endpoints/song-parts"
import { songsApi } from "@/app/api/endpoints/songs"
import { castLines } from "@/app/api/waiting-casts"
import { useAppDispatch } from "@/app/hooks"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { failedBecause } from "@/lib/failed-because"
import { memberName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { isConflict, mayWorkLater } from "@/lib/problem"
import { usesOf, type PartUse } from "@/pages/show/lineup/part-columns"
import { useTexts } from "@/texts"

export interface RemoveColumnProps {
  /** The column whose heading was pressed. Every press is a new one, also on the same column. */
  asked: { part: string } | null
  sid: string
  /** The whole setlist, also what a filter hides. */
  songs: SongDto[]
  /** With the ideas. */
  allSongs: SongDto[]
  members: SpaceMemberDto[]
  /** False also when the reader loses the right to it while the question is open. */
  canRemove: boolean
  /** Columns that were opened by hand, in their order. */
  addedParts: string[]
  setAddedParts: (change: (parts: string[]) => string[]) => void
}

/** A removal that somebody has agreed to. */
interface Removal {
  part: string
  uses: PartUse[]
}

/** Wherever these songs are now: one that went back to the ideas still has its parts. */
const hasAnyOf = (songs: SongDto[], uses: PartUse[]) =>
  songs.some((song) =>
    song.parts.some(({ id }) =>
      uses.some(({ parts }) => parts.some((part) => part.id === id))
    )
  )

/**
 * The question before a part is removed from all songs of the setlist that have it, and the removal. It stays when the
 * question has closed: an answer of the server can still be missing. `useRemoveColumn` loads it once the table stands.
 */
export function RemoveColumn({
  asked,
  sid,
  songs,
  allSongs,
  members,
  canRemove,
  addedParts,
  setAddedParts,
}: RemoveColumnProps) {
  const t = useTexts("show")
  const words = t.lineup.removePart
  const dispatch = useAppDispatch()
  const [removeParts] = useRemovePartsMutation()
  const [restoreParts] = useRestorePartsMutation()
  const [answering, setAnswering] = useState(asked)
  const [asking, setAsking] = useState(asked?.part ?? null)
  /** What the reader has agreed to, while it is on its way. */
  const [sent, setSent] = useState<PartUse[] | null>(null)
  const [hasChanged, setHasChanged] = useState(false)
  /** Got no answer: the server may have removed the part all the same. */
  const [unanswered, setUnanswered] = useState<
    (Removal & { closeError: () => void }) | null
  >(null)
  /** The songs lost this part while something here was about it. `mine`: it may have been this removal. */
  const [gone, setGone] = useState<{
    part: string
    mine: typeof unanswered
  } | null>(null)

  if (asked !== answering) {
    setAnswering(asked)
    setAsking(asked?.part ?? null)
    setHasChanged(false)
  }
  if (asking !== null && !canRemove) setAsking(null)
  // Until it is sent somebody else may change it, and the question says how it is now.
  const uses = sent ?? (asking === null ? [] : usesOf(songs, asking))
  if (unanswered && !sent && !hasAnyOf(allSongs, unanswered.uses)) {
    setGone({ part: unanswered.part, mine: unanswered })
    setUnanswered(null)
    if (asking === unanswered.part) setAsking(null)
  } else if (asking !== null && uses.length === 0) {
    setGone({ part: asking, mine: null })
    setAsking(null)
  }

  const close = (part: string) =>
    setAddedParts((parts) => parts.filter((name) => name !== part))
  const reload = () =>
    dispatch(
      songsApi.endpoints.listSongs.initiate(sid, {
        forceRefetch: true,
        subscribe: false,
      })
    )
  const bringBack = async (part: string, undoId: string, at: number) => {
    try {
      await restoreParts({ sid, undoId }).unwrap()
      if (at !== -1)
        setAddedParts((parts) =>
          parts.includes(part)
            ? parts
            : [...parts.slice(0, at), part, ...parts.slice(at)]
        )
    } catch (error) {
      notify.error(
        failedBecause(words.undoFailed({ part }), error),
        mayWorkLater(error)
          ? { retry: () => void bringBack(part, undoId, at) }
          : undefined
      )
      void reload()
    }
  }

  const send = async ({ part, uses }: Removal) => {
    const at = addedParts.indexOf(part)
    const { undoId } = await removeParts({
      sid,
      body: {
        parts: uses.flatMap(({ song, parts }) =>
          parts.map(({ id, memberIds }) => ({
            songId: song.id,
            partId: id,
            memberIds,
          }))
        ),
      },
    }).unwrap()
    close(part)
    notify.undo(
      words.done({ part, songs: uses.map(({ song }) => song.title) }),
      () => void bringBack(part, undoId, at)
    )
  }

  const confirm = async (removal: Removal) => {
    const { part, uses } = removal
    setSent(uses)
    setHasChanged(false)
    unanswered?.closeError()
    setUnanswered(null)
    // Somebody may have been put there a moment ago, and the server has to know that first.
    await Promise.all(uses.map(({ song }) => castLines.get(song.id)?.done))
    try {
      await send(removal)
      setAsking(null)
    } catch (error) {
      if (isConflict(error)) {
        // The question comes back with what it is about now.
        await reload()
        setHasChanged(true)
      } else {
        const songs = uses.map(({ song }) => song.title)
        const closeError = notify.error(
          failedBecause(words.failed({ part, songs }), error)
        )
        if (mayWorkLater(error)) setUnanswered({ ...removal, closeError })
        void reload()
      }
    }
    setSent(null)
  }

  const tell = useEffectEvent(
    async ({ part, mine }: NonNullable<typeof gone>) => {
      let wasMine = false
      try {
        if (mine) {
          // The server answers the same request the same way once more, so there is an Undo after all.
          await send(mine)
          wasMine = true
        }
      } catch {
        // Then it was somebody else, or this answer got lost too.
      }
      // The songs do not have it any more, whoever that was.
      mine?.closeError()
      if (!wasMine) notify.line(words.gone({ part }))
    }
  )
  useEffect(() => {
    if (gone) void tell(gone)
  }, [gone])

  if (asking === null || uses.length === 0) return null
  const titles = uses.map(({ song }) => song.title)
  const namesOf = ({ memberIds }: PartUse) =>
    memberIds.map((id) => memberName(t, members, id))
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && !sent && setAsking(null)}
      title={words.question({ part: asking, songs: titles })}
      description={words.why({
        isTaken: uses.some(({ memberIds }) => memberIds.length > 0),
        songs: titles,
        bare: uses
          .filter(({ song, parts }) => song.parts.length === parts.length)
          .map(({ song }) => song.title),
      })}
      confirmLabel={words.action({ songs: titles })}
      cancelLabel={t.lineup.keep}
      pending={sent !== null}
      onConfirm={() => void confirm({ part: asking, uses })}
    >
      {hasChanged && (
        <p role="alert" className="mb-3 text-sm text-pretty text-warning-text">
          {words.changed}
        </p>
      )}
      {uses.length === 1 ? (
        // The question has just named the song.
        <p>{words.people(namesOf(uses[0]))}</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {uses.map((use) => (
            <li key={use.song.id} className="flex justify-between gap-4 py-2">
              <span className="min-w-0 font-medium wrap-anywhere">
                {use.song.title}
              </span>
              <span className="max-w-1/2 shrink-0 text-right text-muted-foreground">
                {namesOf(use).join(", ") || t.lineup.nobodyYet}
              </span>
            </li>
          ))}
        </ul>
      )}
    </ConfirmDialog>
  )
}
