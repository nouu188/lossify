import { useMemo } from "react"

import {
  backstageFile,
  useGetBackstageQuery,
} from "@/app/api/endpoints/backstage"
import { useSession } from "@/app/session/use-session"
import type { BackstageDto, BackstagePictureDto } from "@/contracts/api"
import { inWords, type Because } from "@/contracts/problems"
import { useWaiting, type Waiting } from "@/features/backstage/use-waiting"
import { useFormat } from "@/hooks/use-format"
import { useTexts } from "@/texts"

/** A picture of the album, on the server or still only on this device. */
export interface BackstagePicture {
  id: string
  spaceId: string
  /** The address of the small one, for lists. */
  small: string
  /** The address of the whole one. null: it is made of `bytes` when somebody looks at it (use-sharp-address.ts). */
  sharp: string | null
  /** The whole one, while it is only here. */
  bytes?: ArrayBuffer
  /** Who took it. null: they have left the club, or it is of an earlier show. */
  by: string | null
  isOwn: boolean
  note: string
  takenAt: string
  /** null: the server does not have it. */
  addedAt: string | null
  isKept: boolean
  is: "here" | "waiting" | "refused"
  /** Why the server refused it. */
  because?: Because
  /** Taken for an earlier show at the same place: only to look at. */
  isEarlier?: boolean
}

const fromServer = (
  spaceId: string,
  one: BackstagePictureDto,
  names: BackstageDto["names"],
  memberId: string | null
): BackstagePicture => ({
  id: one.id,
  spaceId,
  small: backstageFile({ sid: spaceId, id: one.id }, "small"),
  sharp: backstageFile({ sid: spaceId, id: one.id }, "picture"),
  by: (one.by && names[one.by]) || null,
  isOwn: one.by !== null && one.by === memberId,
  note: one.note,
  takenAt: one.takenAt,
  addedAt: one.addedAt,
  isKept: one.isKept,
  is: "here",
})
const fromHere = (one: Waiting): BackstagePicture => ({
  id: one.id,
  spaceId: one.spaceId,
  small: one.address,
  sharp: null,
  bytes: one.picture,
  by: null,
  isOwn: true,
  note: one.note,
  takenAt: new Date(one.takenAt).toISOString(),
  addedAt: null,
  isKept: one.isKept,
  is: one.state,
  because: one.state === "refused" ? one.because : undefined,
})

/** The pictures of a show, oldest first, together with the reader's own that wait here. */
export function useBackstage(spaceId: string, { skip = false } = {}) {
  const { memberId } = useSession()
  const query = useGetBackstageQuery(spaceId, { skip: skip || !spaceId })
  const waiting = useWaiting(skip ? undefined : spaceId)
  const { data: dto, fulfilledTimeStamp: readAt = 0 } = query
  const pictures = useMemo(() => {
    const there = (dto?.pictures ?? []).map((one) =>
      fromServer(spaceId, one, dto!.names, memberId)
    )
    // An answer that got lost: it waits here, and is there already.
    const arrived = new Set(there.map(({ id }) => id))
    const here = (waiting ?? []).filter(
      ({ id, arrivedAt }) =>
        !arrived.has(id) &&
        // Just sent, and this list was read before: gone for a moment, it would close under whoever looks at it.
        (arrivedAt === undefined || arrivedAt > readAt)
    )
    return [...there, ...here.map(fromHere)].sort((a, b) =>
      a.takenAt.localeCompare(b.takenAt)
    )
  }, [dto, spaceId, memberId, waiting, readAt])
  const before = useMemo(
    () =>
      (dto?.before?.pictures ?? []).map((one) => ({
        ...fromServer(spaceId, one, {}, null),
        isEarlier: true,
      })),
    [dto, spaceId]
  )
  return {
    dto,
    pictures,
    /** What the last show at the same place has kept. */
    before,
    isLoading: query.isLoading,
    /** What waits here is still being read, a moment later than a list that is known already. */
    isReading: waiting === undefined,
    error: query.error,
    refetch: query.refetch,
  }
}

/** What stands over a picture, and what a voice says of it. */
export function useWordsOf() {
  const t = useTexts("pictures")
  const format = useFormat()
  const words = t.backstageAlbum
  return (one: BackstagePicture) => {
    const time = format.time(one.takenAt)
    const who = one.isOwn ? words.you : one.by
    const taken = one.isEarlier
      ? t.dates.dayAndTime(format.fullDate(one.takenAt), time)
      : who
        ? words.by({ who, time })
        : time
    const detail =
      one.is === "refused"
        ? t.backstage.refused({
            why: one.because ? inWords(t.problems, one.because) : null,
          })
        : one.is === "waiting"
          ? `${taken}, ${words.waiting}`
          : taken
    return {
      title: one.note || t.backstage.name,
      detail,
      spoken: [one.note, detail].filter(Boolean).join(", "),
    }
  }
}

/** Not once the others are gone: to turn it off would then delete the picture at once. */
export const canKeepIn = ({ endsAt }: BackstageDto) =>
  Date.parse(endsAt) > Date.now()
