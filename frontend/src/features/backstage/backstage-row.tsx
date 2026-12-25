import { useEffect, useId, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  backstageFile,
  useLazyGetBackstageQuery,
} from "@/app/api/endpoints/backstage"
import { InkScope } from "@/components/shared/ink-scope"
import type { HomeBackstageDto } from "@/contracts/api"
import type { Ink } from "@/contracts/constants"
import { albumOf } from "@/features/backstage/album-path"
import { Pile } from "@/features/backstage/pile"
import { rowLine, type RowLine } from "@/features/backstage/row-line"
import { newOnes, useSeenUntil } from "@/features/backstage/seen"
import { TakeButton } from "@/features/backstage/take-button"
import { fullCode } from "@/features/backstage/load-full"
import { useRun } from "@/features/backstage/use-run"
import { useWaiting } from "@/features/backstage/use-waiting"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** What the row needs of the pictures. On Home there is no more of them. */
export type RowPictures = Pick<
  HomeBackstageDto,
  "spaceId" | "count" | "mayAdd" | "wantsStage" | "paused"
> & {
  /** `addedAt` null: only on this device. */
  pictures: { id: string; addedAt: string | null; isOwn: boolean }[]
}

/**
 * "Hậu trường" in one row, on Home and above the albums: the little pile and its words open the pictures, the button
 * takes one. `isNow` false: only while there is something for the reader.
 */
export function BackstageRow({
  about,
  showName = null,
  ink,
  isNow = true,
  className,
}: {
  about: RowPictures
  /** When the page is about another show. */
  showName?: string | null
  ink: Ink | undefined
  isNow?: boolean
  className?: string
}) {
  const { backstage: t } = useTexts()
  const { spaceId, mayAdd, wantsStage } = about
  const navigate = useNavigate()
  const lineId = useId()
  const pile = useRef<HTMLButtonElement>(null)
  const run = useRun(() => pile.current)
  const [loadList] = useLazyGetBackstageQuery()

  const here = (useWaiting(spaceId) ?? []).filter(
    (one) =>
      one.arrivedAt === undefined &&
      !about.pictures.some(({ id }) => id === one.id)
  )
  const stuck = here.filter((one) => one.state === "refused")
  const waiting = here.filter((one) => one.state === "waiting")
  const fresh = newOnes(about.pictures, useSeenUntil(spaceId))
  const line = rowLine({
    stuck: stuck.length,
    waiting: waiting.length,
    hasKeptWaiting: waiting.some((one) => one.isKept),
    isFullDay: waiting.some((one) => one.because),
    wantsStage,
    fresh: fresh.length,
    all: about.count + here.length,
  })

  // Until next month there are none to look at. The album says why.
  const isPaused = about.paused?.what === "all"
  // So that a press shows the first new one at once, with who took it.
  const hasFresh = fresh.length > 0 && !isPaused
  useEffect(() => {
    if (!hasFresh) return
    fullCode.loadAhead()
    void loadList(spaceId, true)
  }, [hasFresh, spaceId, loadList])

  // Once it was there it stays until the page goes: the last new picture would take it away, and the page would jump.
  const isWanted = isNow || fresh.length + here.length > 0
  const [wanted, setWanted] = useState<string>()
  if (isWanted && wanted !== spaceId) setWanted(spaceId)
  const isShown =
    (isWanted || wanted === spaceId) && (mayAdd || line.opens !== null)

  const small = (id: string) => backstageFile({ sid: spaceId, id }, "small")
  // On top lies what the words are about.
  const isFirst = new Set(fresh.map(({ id }) => id))
  const prints = (
    isPaused
      ? []
      : [...about.pictures.filter(({ id }) => !isFirst.has(id)), ...fresh]
  )
    .slice(-3)
    .map(({ id }) => small(id))
    .concat([...waiting, ...stuck].map((one) => one.address))

  const press = () => {
    if (line.opens === "stuck")
      run.open({ spaceId, kind: "stuck", ids: stuck.map(({ id }) => id) })
    else if (line.opens === "fresh" && !isPaused)
      run.open({ spaceId, kind: "fresh", ids: fresh.map(({ id }) => id) })
    else void navigate(albumOf(spaceId))
  }
  const spoken = {
    stuck: () => t.pile.stuck({ n: stuck.length, show: showName }),
    fresh: () => t.pile.fresh({ n: fresh.length, show: showName }),
    album: () => t.pile.album({ n: about.count + here.length, show: showName }),
  }
  const says = wordsOf(t, line)
  const words = (
    <span className="grid min-w-0">
      <span className="font-semibold group-hover/pile:underline group-hover/pile:underline-offset-4">
        {t.name}
      </span>
      <span
        id={lineId}
        className={cn(
          "text-sm wrap-anywhere",
          line.is === "fresh" || line.is === "stuck"
            ? "font-semibold text-ink-text"
            : "text-muted-foreground"
        )}
      >
        {showName ? t.ofShow({ show: showName, line: says }) : says}
      </span>
    </span>
  )
  return (
    // The pictures on the whole screen outlive the row.
    <InkScope ink={ink}>
      {isShown && (
        <section
          aria-label={t.name}
          className={cn(
            "flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2",
            className
          )}
        >
          {line.opens ? (
            <button
              ref={pile}
              type="button"
              aria-label={spoken[line.opens]()}
              // The name says what a press does. What else the row says is read after it.
              aria-describedby={
                ["waiting", "tomorrow", "hint"].includes(line.is)
                  ? lineId
                  : undefined
              }
              onClick={press}
              className="group/pile flex min-h-14 min-w-0 flex-1 basis-40 items-center gap-3 rounded-lg text-left"
            >
              {prints.length > 0 && (
                <Pile
                  pictures={prints}
                  className="transition-transform duration-(--duration-base) ease-(--ease-standard) group-active/pile:scale-97"
                />
              )}
              {words}
            </button>
          ) : (
            <div className="flex min-h-14 min-w-0 flex-1 basis-40 items-center">
              {words}
            </div>
          )}
          {mayAdd && <TakeButton spaceId={spaceId} />}
        </section>
      )}
      {run.full}
    </InkScope>
  )
}

type Words = ReturnType<typeof useTexts>["backstage"]
function wordsOf(t: Words, { is, count }: RowLine): string {
  if (is === "whole" || is === "hint") return t[is]
  return t[is](count)
}
