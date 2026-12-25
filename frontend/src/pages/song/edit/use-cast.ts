import { useCallback } from "react"

import { showSong, songsApi } from "@/app/api/endpoints/songs"
import { spacesApi } from "@/app/api/endpoints/spaces"
import {
  castLines,
  castOf,
  undoOf,
  type CastChange,
  type CastLine,
} from "@/app/api/waiting-casts"
import { useAppDispatch } from "@/app/hooks"
import type { AppDispatch, RootState } from "@/app/store"
import type { MemberDto, SongDto } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { memberName } from "@/lib/names"
import { notify } from "@/lib/notify"
import {
  isApiError,
  isConflict,
  mayWorkLater,
  problemMessage,
} from "@/lib/problem"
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
          body: toFormValues({ ...line.saved, parts: castOf(line) }),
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

/** Another conflict says nothing new, and what the server says about fields is about a form. */
const hasReason = (error: unknown) =>
  isApiError(error) &&
  (error.offline || [403, 404, 429].includes(Number(error.status)))

function sayLost(
  t: Texts,
  dispatch: AppDispatch,
  song: SongDto,
  lost: CastChange[],
  error: unknown
) {
  const what = t.song.cast.failed({
    parts: [...new Set(lost.map((change) => change.part))],
    song: song.title,
  })
  lost.forEach((change) => change.closeUndo?.())
  const retry = () =>
    lost.forEach((change) => void dispatch(castWithUndo(t, song, change)))
  notify.error(
    hasReason(error) ? `${what} ${problemMessage(error, "")}` : what,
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
    change: CastChange,
    { text, afterUndo }: CastOptions = {}
  ) =>
  (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
    const members =
      spacesApi.endpoints.listSpaceMembers.select(song.spaceId)(getState())
        .data ?? []
    const namesOnlyIn = (ids: string[] | null, others: string[] | null) =>
      (ids ?? [])
        .filter((id) => !others?.includes(id))
        .map((id) => memberName(t, members, id))
    const closeUndo = notify.undo(
      text ??
        t.song.cast.changed({
          song: song.title,
          part: change.part,
          added: namesOnlyIn(change.after, change.before),
          removed: namesOnlyIn(change.before, change.after),
        }),
      () =>
        void dispatch(castQuietly(t, song, undoOf(change))).then(() =>
          afterUndo?.()
        )
    )
    return dispatch(castQuietly(t, song, { ...change, closeUndo }))
  }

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
      partName: string,
      memberIds: string[],
      options?: CastOptions
    ) => {
      const part = song.parts.find((p) => sameName(p.name, partName))
      return dispatch(
        castWithUndo(
          t,
          song,
          {
            part: part?.name ?? partName,
            partId: part?.id ?? crypto.randomUUID(),
            before: part?.memberIds ?? null,
            after: memberIds,
          },
          options
        )
      )
    },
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
    partName: string,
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
      await cast(song, partName, [...others, person.id], {
        text: words.newInShow({
          name: person.name,
          part: partName,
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
