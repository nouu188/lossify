import { useCallback, useState } from "react"

import {
  useFinalizeSongMutation,
  useMoveSongMutation,
  useUnfinalizeSongMutation,
} from "@/app/api/endpoints/songs"
import type { LineupSection } from "@/contracts/api"
import {
  findSongLocation,
  moveSong as moveSongInLineup,
} from "@/contracts/logic"
import { isApiError, isRefusal, problemMessage } from "@/lib/problem"
import { notify } from "@/lib/notify"
import { returnedToIdeasMessage } from "@/pages/show/ideas/idea-undo"
import { sectionPosition } from "@/pages/show/lineup/section-position"
import { useTexts } from "@/texts"

export interface MoveTarget {
  sectionId: string
  index: number
}

/**
 * Lineup moves with their announcement and Undo.
 * The optimistic update lives in the endpoint; this hook adds the copy.
 */
export function useLineupActions({
  spaceId,
  lineup,
}: {
  spaceId: string
  lineup: LineupSection[]
}) {
  const t = useTexts("show")
  const [moveSong] = useMoveSongMutation()
  const [finalizeSong] = useFinalizeSongMutation()
  const [unfinalizeSong] = useUnfinalizeSongMutation()
  const [announcement, setAnnouncement] = useState("")
  // Changes on every move so the same message is announced again.
  const [announceKey, setAnnounceKey] = useState(0)

  const announce = useCallback((message: string) => {
    setAnnouncement(message)
    setAnnounceKey((k) => k + 1)
  }, [])

  const failed = useCallback(
    (error: unknown, song: string) => {
      const said = t.lineup.movedMeanwhile({ song })
      notify.error(
        (isApiError(error) && error.offline) || isRefusal(error)
          ? problemMessage(error, said)
          : said
      )
    },
    [t]
  )

  const moveTo = useCallback(
    (songId: string, title: string, target: MoveTarget) => {
      const from = findSongLocation(lineup, songId)
      if (!from) return
      if (from.sectionId === target.sectionId && from.index === target.index)
        return

      const next = moveSongInLineup(
        lineup,
        songId,
        target.sectionId,
        target.index
      )
      const place = {
        song: title,
        number: sectionPosition(next, songId, target.sectionId),
        section: next.find((s) => s.id === target.sectionId)?.name ?? "",
      }
      announce(t.lineup.moved(place))

      moveSong({
        sid: spaceId,
        songId,
        sectionId: target.sectionId,
        index: target.index,
      })
        .unwrap()
        .catch((error: unknown) => failed(error, title))

      notify.undo(t.lineup.movedUndo(place), () => {
        announce(t.lineup.movedBack({ song: title }))
        moveSong({
          sid: spaceId,
          songId,
          sectionId: from.sectionId,
          index: from.index,
        })
          .unwrap()
          .catch((error: unknown) => failed(error, title))
      })
    },
    [announce, failed, lineup, moveSong, spaceId, t]
  )

  const returnToIdeas = useCallback(
    async (songId: string, title: string) => {
      const from = findSongLocation(lineup, songId)
      try {
        const result = await unfinalizeSong({ sid: spaceId, songId }).unwrap()
        // Undo re-finalizes only: rehearsal memberships removed here are not restored (the toast says so).
        notify.undo(
          returnedToIdeasMessage(t, title, result.removedFromRehearsals ?? 0),
          () => {
            if (!from) return
            finalizeSong({
              sid: spaceId,
              songId,
              sectionId: from.sectionId,
              index: from.index,
            })
              .unwrap()
              .catch((error: unknown) =>
                notify.failed(
                  error,
                  t.lineup.toIdeas.undoFailed({ song: title })
                )
              )
          }
        )
      } catch (error) {
        notify.failed(error, t.lineup.toIdeas.failed({ song: title }))
      }
    },
    [finalizeSong, lineup, spaceId, t, unfinalizeSong]
  )

  return { moveTo, returnToIdeas, announce, announcement, announceKey }
}
