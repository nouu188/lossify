import { useEffect, useEffectEvent, useState } from "react"
import { useNavigate } from "react-router-dom"

import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { InkScope } from "@/components/shared/ink-scope"
import { albumOf } from "@/features/backstage/album-path"
import {
  BackstageChoice,
  RemoveBackstage,
  TakeBackstage,
} from "@/features/backstage/picture-actions"
import { sayGone } from "@/features/backstage/use-remove"
import { markSeen } from "@/features/backstage/seen"
import {
  canKeepIn,
  useBackstage,
  useWordsOf,
} from "@/features/backstage/use-backstage"
import type { Run } from "@/features/backstage/use-run"
import { useSharpAddress } from "@/features/backstage/use-sharp-address"
import { PictureFull } from "@/features/pictures/picture-full"
import { useTexts } from "@/texts"

/** A few pictures on the whole screen, over the page somebody is on: a tap for the next, and after the last it closes. */
export type FullOf = Run & {
  onClose: () => void
  finalFocus?: () => HTMLElement | null
}

export default function BackstageFull({
  spaceId,
  ids,
  kind,
  onClose,
  finalFocus,
}: FullOf) {
  const t = useTexts("pictures")
  const words = t.backstageAlbum
  const navigate = useNavigate()
  const space = useGetSpaceQuery(spaceId).data
  const { dto, pictures, before, ...list } = useBackstage(spaceId)
  const isLoading = list.isLoading || list.isReading
  const wordsOf = useWordsOf()

  const all = kind === "before" ? before : pictures
  const items = ids.flatMap((id) => all.find((one) => one.id === id) ?? [])
  const [now, setNow] = useState<{ id: string; at: number; lost?: string }>({
    id: ids[0],
    at: 0,
  })
  const found = items.findIndex(({ id }) => id === now.id)
  // Somebody may delete the one that is looked at: the next one comes to its place, or else the last one.
  const at = found !== -1 ? found : Math.min(now.at, items.length - 1)
  const picture = at >= 0 ? items[at] : undefined
  const sharpOf = useSharpAddress(picture)

  const isOver = !isLoading && picture === undefined
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (isOver) close()
  }, [isOver])

  if (found === -1 && picture && !isLoading)
    setNow({ id: picture.id, at, lost: now.id })
  const { lost } = now
  // Not deleted, only not sent until next month.
  const isPaused = dto?.paused?.what === "all"
  useEffect(() => {
    if (lost && !isPaused) sayGone(lost)
  }, [lost, isPaused])

  const addedAt = picture && !picture.isOwn ? picture.addedAt : null
  const isFresh = kind === "fresh"
  useEffect(() => {
    if (isFresh) markSeen(spaceId, addedAt)
  }, [isFresh, spaceId, addedAt])

  const next = [items[at + 1]?.sharp, items[at + 2]?.sharp]
    .filter(Boolean)
    .join(" ")
  useEffect(() => loadAhead(next), [next])

  if (!picture) return null
  const canManage = space?.canManage ?? false
  const isEarlier = kind === "before"
  const hasTip = isFresh && at === 0 && items.length > 1
  const canKeep = canManage && !isEarlier && dto !== undefined && canKeepIn(dto)
  return (
    <InkScope ink={space?.cover.ink} className="contents">
      <PictureFull
        items={items.map((one) => ({
          id: one.id,
          small: one.small,
          sharp: sharpOf(one),
          ...wordsOf(one),
        }))}
        at={at}
        onAt={(at) => setNow({ id: items[at].id, at })}
        onClose={onClose}
        tap="next"
        placeOf={isFresh ? words.placeNew : undefined}
        finalFocus={finalFocus}
        actions={
          <>
            {!isEarlier && (
              <RemoveBackstage picture={picture} canManage={canManage} />
            )}
            <TakeBackstage picture={picture} />
          </>
        }
        start={
          isFresh && (
            <button
              type="button"
              aria-label={words.seeAllSpoken}
              onClick={() => void navigate(albumOf(spaceId), { replace: true })}
              className="min-h-11 px-2.5 text-sm font-semibold whitespace-nowrap underline underline-offset-4"
            >
              {words.seeAll}
            </button>
          )
        }
        choice={
          (canKeep || picture.is === "refused") && (
            <BackstageChoice picture={picture} />
          )
        }
        // It keeps its height without the tip, so that the picture never moves from one to the next.
        end={
          isFresh && (
            <div className="relative">
              {hasTip && (
                <p className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-popover px-3.5 py-2 text-center text-sm">
                  {words.tapNext}
                </p>
              )}
            </div>
          )
        }
      />
    </InkScope>
  )
}

/** The next ones are there before the tap. Not for somebody who saves data. */
function loadAhead(addresses: string) {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean }
  }
  if (!addresses || connection?.saveData) return
  for (const address of addresses.split(" ")) {
    const ahead = new Image()
    // As <Layers> asks for it, or the browser loads it twice.
    ahead.crossOrigin = "anonymous"
    ahead.src = address
  }
}
