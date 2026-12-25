import { useCallback } from "react"

import {
  applyCast,
  castToSend,
  isRemoval,
  isReturn,
  removalOf,
  type CastChange,
  type PartRemoval,
  type PeopleChange,
} from "@/app/api/cast-changes"
import { showSong, songsApi } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { castLines, type CastLine } from "@/app/api/waiting-casts"
import { useAppDispatch } from "@/app/hooks"
import type { AppDispatch, RootState } from "@/app/store"
import type {
  MemberDto,
  SongDto,
  SongPart,
  SpaceMemberDto,
} from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { failedBecause } from "@/lib/failed-because"
import { memberName } from "@/lib/names"
import { notify } from "@/lib/notify"
import { isConflict, mayWorkLater } from "@/lib/problem"
import { newerSong, toFormValues } from "@/pages/song/edit/song-values"
import { useTexts } from "@/texts"
import type { TextsOf } from "@/texts/packs"

type Texts = TextsOf<"show">

/** So often somebody else may be faster with the same song before a change is given up. */
const TRIES = 5
/** Two people who are both busy with one song would otherwise go on meeting each other. */
const shortPause = () =>
  new Promise((resolve) => setTimeout(resolve, Math.random() * 200))

/** Saves the song with everything that waits. Refused because somebody else was faster: again on top of theirs. */
async function put(dispatch: AppDispatch, line: CastLine) {
  const send = () =>
    dispatch(
      songsApi.endpoints.updateSong.initiate(
        {
          sid: line.saved.spaceId,
          songId: line.saved.id,
          body: toFormValues({ ...line.saved, parts: castToSend(line) }),
        },
        { track: false }
      )
    ).unwrap()
  for (let tries = 1; ; tries++)
    try {
      return await send()
    } catch (error) {
      const theirs = isConflict(error) ? newerSong(error) : null
      if (!theirs || tries === TRIES) throw error
      line.saved = theirs
      await shortPause()
    }
}

/** Taps wait in line per song: every request needs the version that the one before it was answered with. */
async function saveLine(t: Texts, dispatch: AppDispatch, line: CastLine) {
  while (line.waiting.length > 0) {
    const sent = line.waiting.length
    try {
      line.saved = await put(dispatch, line)
      sayStayed(t, line.saved, line.waiting.slice(0, sent))
      line.waiting = line.waiting.slice(sent)
    } catch (error) {
      const lost = line.waiting.slice(0, sent)
      line.waiting = line.waiting.slice(sent)
      dispatch(showSong(line.saved.spaceId, line.saved))
      sayLost(t, dispatch, line.saved, lost, error)
    }
  }
  castLines.delete(line.saved.id)
}

/** A part that somebody removes stays when somebody else has just put a person on it. */
function sayStayed(t: Texts, song: SongDto, sent: CastChange[]) {
  sent.forEach((change, i) => {
    if (!isRemoval(change) || change.taken.parts.length > 0) return
    // Taken back before it was sent.
    if (sent.slice(i).some((c) => isReturn(c) && c.undoes === change)) return
    change.closeUndo?.()
    notify.line(t.song.cast.partStayed({ part: change.part, song: song.title }))
  })
}

function sayLost(
  t: Texts,
  dispatch: AppDispatch,
  song: SongDto,
  lost: CastChange[],
  error: unknown
) {
  const words = t.song.cast
  const removed = lost.filter(isRemoval)
  const others = lost.filter((change) => !isRemoval(change))
  const what = [
    ...removed.map(({ part }) =>
      words.partNotRemoved({ part, song: song.title })
    ),
    ...(others.length > 0
      ? [
          words.failed({
            parts: [...new Set(others.map((change) => change.part))],
            song: song.title,
          }),
        ]
      : []),
  ].join(" ")
  lost.forEach((change) => change.closeUndo?.())
  const retry = () => {
    for (const change of lost)
      void dispatch(
        isReturn(change)
          ? castQuietly(t, song, change)
          : castWithUndo(t, song, change)
      )
  }
  notify.error(
    failedBecause(what, error),
    // Again, a conflict is about the song as it is by then.
    mayWorkLater(error) || isConflict(error) ? { retry } : undefined
  )
}

/** Shows a change at once and saves it as soon as the ones before it are. Ends when the song is saved. */
const castQuietly =
  (t: Texts, song: SongDto, change: CastChange) =>
  (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const running = castLines.get(song.id)
    const line: CastLine = running ?? {
      saved:
        songsApi.endpoints.listSongs
          .select(song.spaceId)(getState())
          .data?.find((s) => s.id === song.id) ?? song,
      waiting: [],
      apply: applyCast,
      done: Promise.resolve(),
    }
    line.waiting = [...line.waiting, change]
    castLines.set(song.id, line)
    dispatch(showSong(song.spaceId, line.saved))
    if (!running) line.done = saveLine(t, dispatch, line)
    return line.done
  }

interface CastOptions {
  /** Said instead of "Mỹ Ngọc is on Bass in Về Ăn Cơm". */
  text?: string
  /** What else to take back, once the part is as it was. */
  afterUndo?: () => Promise<void>
}

const castWithUndo =
  (
    t: Texts,
    song: SongDto,
    wanted: PeopleChange | PartRemoval,
    { text, afterUndo }: CastOptions = {}
  ) =>
  (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const change = { ...wanted }
    const peopleNow = () =>
      spacesApi.endpoints.listSpaceMembers.select(song.spaceId)(getState()).data
    const undo = () => {
      const here = peopleNow()
      const back = undoOf(
        change,
        // The server would refuse all of it because of one person who has left the show since.
        (id) => !here || here.some((person) => person.memberId === id)
      )
      void dispatch(castQuietly(t, song, back)).then(() => afterUndo?.())
    }
    change.closeUndo = notify.undo(
      text ?? whatChanged(t, song, change, peopleNow() ?? []),
      undo,
      isRemoval(change) && change.seen.length === song.parts.length
        ? t.song.cast.noPartsLeft
        : undefined
    )
    return dispatch(castQuietly(t, song, change))
  }

function undoOf(
  change: PeopleChange | PartRemoval,
  isHere: (memberId: string) => boolean
): CastChange {
  if (isRemoval(change)) return { part: change.part, undoes: change, isHere }
  const { part, partId, twins, before, after } = change
  return {
    part,
    partId,
    twins,
    before: after,
    after: before?.filter(isHere) ?? null,
  }
}

function whatChanged(
  t: Texts,
  song: SongDto,
  change: PeopleChange | PartRemoval,
  members: SpaceMemberDto[]
): string {
  const words = t.song.cast
  const place = { part: change.part, song: song.title }
  if (isRemoval(change)) return words.partRemoved(place)
  const namesOnlyIn = (ids: string[] | null, others: string[] | null) =>
    (ids ?? [])
      .filter((id) => !others?.includes(id))
      .map((id) => memberName(t, members, id))
  return words.changed({
    ...place,
    added: namesOnlyIn(change.after, change.before),
    removed: namesOnlyIn(change.before, change.after),
  })
}

const twinsOf = (song: SongDto, name: string, id: string | undefined) =>
  song.parts
    .filter((part) => part.id !== id && sameName(part.name, name))
    .map((part) => part.id)

/** A name, also of a part that the song does not have yet, or the part itself: a song can have two guitars. */
export type WantedPart = string | Pick<SongPart, "id" | "name">

const nameOf = (wanted: WantedPart) =>
  typeof wanted === "string" ? wanted : wanted.name

export const findPart = (song: SongDto, wanted: WantedPart) =>
  song.parts.find(
    (part) => typeof wanted !== "string" && part.id === wanted.id
  ) ?? song.parts.find((part) => sameName(part.name, nameOf(wanted)))

/**
 * Puts these people on one part of a song, adding the part when the song lacks it. It shows at once, offers Undo,
 * and reports by itself when it could not be saved. Taps that follow each other quickly are all kept.
 */
export function useCast() {
  const t = useTexts("show")
  const dispatch = useAppDispatch()
  return useCallback(
    (
      song: SongDto,
      wanted: WantedPart,
      memberIds: string[],
      options?: CastOptions
    ) => {
      const part = findPart(song, wanted)
      const name = part?.name ?? nameOf(wanted)
      const change: PeopleChange = {
        part: name,
        partId: part?.id ?? crypto.randomUUID(),
        twins: twinsOf(song, name, part?.id),
        before: part?.memberIds ?? null,
        after: memberIds,
      }
      return dispatch(castWithUndo(t, song, change, options))
    },
    [dispatch, t]
  )
}

/**
 * Removes parts of one name from a song, with whoever is on them. Saved like a change of people. What these people have
 * said about the song stays with it and counts again after Undo.
 */
export function useRemovePart() {
  const t = useTexts("show")
  const dispatch = useAppDispatch()
  return useCallback(
    (song: SongDto, parts: SongPart[]) =>
      dispatch(castWithUndo(t, song, removalOf(song, parts))),
    [dispatch, t]
  )
}

/** Puts somebody from the club on a part who is not in this show yet: into the show first, then on the part. */
export function useCastNewcomer() {
  const t = useTexts("show")
  const dispatch = useAppDispatch()
  const cast = useCast()
  return async (
    song: SongDto,
    part: WantedPart,
    person: MemberDto,
    /** Who else is on the part then. */
    others: string[]
  ) => {
    const sid = song.spaceId
    const words = t.song.cast
    try {
      const { added } = await dispatch(
        spacesApi.endpoints.addSpaceMembers.initiate(
          { sid, body: { memberIds: [person.id] } },
          { track: false }
        )
      ).unwrap()
      // Known here before the list is loaded again, or the part would say "Someone who left" for a moment.
      dispatch(
        spacesApi.util.updateQueryData("listSpaceMembers", sid, (list) => {
          list.push(
            ...added.filter((a) => !list.some((m) => m.memberId === a.memberId))
          )
        })
      )
      await cast(song, part, [...others, person.id], {
        text: words.newInShow({
          name: person.name,
          part: nameOf(part),
          song: song.title,
        }),
        afterUndo: async () => {
          if (added.length === 0) return
          await dispatch(
            spacesApi.endpoints.takeBackSpaceMembers.initiate(
              { sid, body: { memberIds: [person.id] } },
              { track: false }
            )
          )
            .unwrap()
            .catch((error: unknown) =>
              notify.failed(error, words.stillInShow(person))
            )
        },
      })
    } catch (error) {
      notify.failed(error, words.notInShow(person))
    }
  }
}
