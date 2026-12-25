import { MoreHorizontal } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type Ref } from "react"

import { backstageZip } from "@/app/api/endpoints/backstage"
import { EmptyState } from "@/components/states/empty-state"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { BackstageDto, SpaceDto } from "@/contracts/api"
import { inWords } from "@/contracts/problems"
import { cameraWayHere } from "@/features/backstage/camera-way"
import { markSeen } from "@/features/backstage/seen"
import { whyPaused } from "@/features/backstage/use-backstage"
import { usePicturesToCamera } from "@/features/backstage/use-file-choice"
import { useLearnWhyLost } from "@/features/backstage/use-learn-why-lost"
import { useFormat } from "@/hooks/use-format"
import { useViewParams } from "@/hooks/use-view-params"
import { chatLinks } from "@/lib/chat-links"
import { buildBackstageMessage } from "@/lib/chat-messages"
import { notify } from "@/lib/notify"
import { sendLabel, sendMessage } from "@/lib/send-message"
import { KeepsPlace } from "@/pages/show/pictures/keeps-place"
import { PictureGrid, type Loaded } from "@/pages/show/pictures/picture-grid"
import {
  useBackstageAlbum,
  type BackstageOnly,
} from "@/pages/show/pictures/use-backstage-album"
import { useTexts } from "@/texts"

/** A screen of a phone. With fewer nobody needs a switch. */
const MANY = 9
/** Whoever only passes through has not looked. */
const LOOK_MS = 1000

/** The pictures the people of a show took themselves, by days. The row over it takes new ones. */
export function BackstageAlbum({
  space,
  dto,
  isOnly,
}: {
  space: SpaceDto
  dto: BackstageDto
  /** The show has no album from Drive. */
  isOnly: boolean
}) {
  const t = useTexts("pictures")
  const words = t.backstageAlbum
  const Heading = isOnly ? "h3" : "h4"
  const format = useFormat()
  const { view, setView } = useViewParams()
  const { canManage, id: spaceId } = space
  const { pictures } = useBackstageAlbum(spaceId)
  const { paused } = dto
  const kept = pictures.filter(({ isKept }) => isKept).length
  const hasSwitch = pictures.length > MANY && kept > 0
  const only: BackstageOnly =
    hasSwitch && view.only === "kept" ? "kept" : undefined
  const { days, inOrder } = useBackstageAlbum(spaceId, { only })
  useSeenOnLeaving(spaceId, dto)

  const { round, failed, onLoaded, retry } = useFailedPictures()
  useLearnWhyLost(failed > 0)
  /** The day after which only the kept ones are left. */
  const [isOver] = useState(() => Date.parse(dto.endsAt) <= Date.now())
  const about =
    only || isOver
      ? [
          words.keptUntil(format.dayOf(dto.keptUntil)),
          canManage && words.keptSafe,
        ]
      : [words.ends(format.dayOf(dto.endsAt)), words.yours]

  if (pictures.length === 0 && !paused)
    return (
      <EmptyState
        kind={dto.mayAdd ? "first-run" : "waiting"}
        title={words.empty}
        description={[
          words.emptyWhy,
          canManage && isOnly && t.pictures.emptyHowTo,
        ]
          .filter(Boolean)
          .join(" ")}
      />
    )

  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {about.filter(Boolean).join(" ")}
        </p>
        <AlbumMenu space={space} dto={dto} count={dto.pictures.length} />
      </div>
      {paused && (
        <p role="status" className="max-w-prose text-pretty">
          {inWords(t.problems, whyPaused(paused))}
        </p>
      )}
      {hasSwitch && (
        <ToggleGroup
          variant="segmented"
          aria-label={words.which}
          value={[only ?? "every"]}
          onValueChange={([next]) =>
            next && setView({ only: next === "kept" ? "kept" : null })
          }
          className="justify-self-start"
        >
          <ToggleGroupItem value="every">{words.every}</ToggleGroupItem>
          <ToggleGroupItem value="kept">{words.kept}</ToggleGroupItem>
        </ToggleGroup>
      )}
      <KeepsPlace>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
          {days.map(({ key, at, is, before, pictures: ofDay }) => {
            const day = format.dayOf(at)
            return (
              <section key={key} aria-labelledby={`day-${key}`}>
                <Heading
                  id={`day-${key}`}
                  className="mb-2 flex flex-wrap items-baseline gap-x-3 font-semibold"
                >
                  {is === "day" ? format.day(at) : words[is](day)}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t.backstage.count(ofDay.length)}
                  </span>
                </Heading>
                <PictureGrid
                  spaceId={spaceId}
                  from={{ backstage: true, ...(only && { only }) }}
                  pictures={ofDay}
                  before={before}
                  all={inOrder.length}
                  isWhole={false}
                  round={round}
                  onLoaded={onLoaded(key)}
                />
              </section>
            )
          })}
        </div>
      </KeepsPlace>
      {failed > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground"
        >
          <p>{t.pictures.album.notLoaded(failed)}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            {t.common.retry}
          </Button>
        </div>
      )}
    </div>
  )
}

/** One grid for each day, and one sentence for all that did not load. */
function useFailedPictures() {
  const [round, setRound] = useState(0)
  const [failedOf, setFailedOf] = useState<Record<string, number>>({})
  // The grid reports again whenever this is another function, so each day keeps its own.
  const known = useRef(new Map<string, (loaded: Loaded) => void>())
  const onLoaded = useCallback((day: string) => {
    const before = known.current.get(day)
    if (before) return before
    const report = ({ failed }: Loaded) =>
      setFailedOf((now) =>
        (now[day] ?? 0) === failed ? now : { ...now, [day]: failed }
      )
    known.current.set(day, report)
    return report
  }, [])
  return {
    round,
    failed: Object.values(failedOf).reduce((sum, one) => sum + one, 0),
    onLoaded,
    retry: () => setRound(round + 1),
  }
}

/** Whoever has had the album before them has seen what is new in it, once they go. Until then the row says it. */
function useSeenOnLeaving(spaceId: string, { pictures }: BackstageDto) {
  const latest = useRef<string | null>(null)
  useEffect(() => {
    latest.current = pictures.reduce<string | null>(
      (last, { addedAt }) => (last && last > addedAt ? last : addedAt),
      null
    )
  }, [pictures])
  useEffect(() => {
    const since = performance.now()
    const leave = () => {
      if (performance.now() - since > LOOK_MS) markSeen(spaceId, latest.current)
    }
    window.addEventListener("pagehide", leave)
    return () => {
      window.removeEventListener("pagehide", leave)
      leave()
    }
  }, [spaceId])
}

function AlbumMenu({
  ref,
  space: { id, name, canManage },
  dto,
  count,
}: {
  ref?: Ref<HTMLButtonElement>
  space: SpaceDto
  dto: BackstageDto
  /** On the server: only these can be sent and downloaded. */
  count: number
}) {
  const t = useTexts("pictures")
  const { choose, fields } = usePicturesToCamera(id)
  // On a computer the button of the row does the same.
  const canChoose = dto.mayAdd && cameraWayHere() !== "files"
  if (!canChoose && count === 0) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={ref}
              variant="ghost"
              size="icon-sm"
              className="-mt-2"
              aria-label={t.common.moreFor({ name: t.backstage.name })}
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {canChoose && (
            <DropdownMenuItem onClick={() => choose("files")}>
              {t.backstage.choose}
            </DropdownMenuItem>
          )}
          {count > 0 && (
            <DropdownMenuItem
              onClick={() =>
                void sendMessage(
                  buildBackstageMessage(t, {
                    showName: name,
                    pictures: count,
                    link: chatLinks.backstage(id),
                  })
                )
              }
            >
              {sendLabel(t.shared.send.pictures)}
            </DropdownMenuItem>
          )}
          {/* The file has the large ones. */}
          {canManage && count > 0 && !dto.paused && (
            <DropdownMenuItem
              onClick={() => notify.success(t.backstageAlbum.zipped)}
              render={<a href={backstageZip(id)} download />}
            >
              {t.backstageAlbum.zip(count)}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {fields}
    </>
  )
}
