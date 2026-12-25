import { ChevronDown } from "lucide-react"
import { useEffect, useId, useState } from "react"

import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { orderForLessWaiting } from "@/contracts/logic"
import { useIsMobile } from "@/hooks/use-mobile"
import { latePart } from "@/lib/late-part"
import { cn } from "@/lib/utils"
import type { PlaceOf } from "@/pages/show/rehearsals/planner/run-order-list"
import { useTexts } from "@/texts"

/** Loaded with the first song that is picked, on a phone too: there it is folded at first. */
const listCode = latePart(async () => {
  const { RunOrderList } =
    await import("@/pages/show/rehearsals/planner/run-order-list")
  return RunOrderList
})

/**
 * The picked songs in the order they are rehearsed. It decides who has to come early and who can leave. Folded on a
 * phone, where it would lie between the songs and the times, and most people keep the order in which they picked.
 */
export function RunOrder({
  songs,
  memberById,
  startLabels,
  durationMinutes,
  onReorder,
}: {
  songs: SongDto[]
  memberById: Map<string, SpaceMemberDto>
  /** Rough clock time each song starts, once a day is chosen. */
  startLabels: string[] | null
  durationMinutes: number
  onReorder: (songIds: string[]) => void
}) {
  const t = useTexts("show")
  const { order } = t.planner
  const canFold = useIsMobile()
  const [unfolded, setUnfolded] = useState(false)
  const isOpen = !canFold || unfolded
  useEffect(() => {
    // Without it the order stays as it is, and everything else in the planner works.
    listCode.get().catch(() => undefined)
  }, [])
  const listId = useId()
  const [message, setMessage] = useState("")
  /** What "Less waiting" did, shown until the order changes again. */
  const [shortened, setShortened] = useState<{
    before: string[]
    after: string[]
    minutes: number
  } | null>(null)
  const ids = songs.map((s) => s.id)
  /** For the sentences that tell where a song is. */
  const at = (id: string | number, index: number): PlaceOf => ({
    song: songs.find((s) => s.id === id)?.title ?? "",
    place: index + 1,
    all: songs.length,
  })

  const put = (id: string, to: number) => {
    const others = ids.filter((other) => other !== id)
    onReorder([...others.slice(0, to), id, ...others.slice(to)])
  }
  const move = (id: string, to: number) => {
    if (to < 0 || to >= ids.length || ids.indexOf(id) === to) return
    put(id, to)
    setMessage(order.moved(at(id, to)))
  }

  const lessWaiting = () => {
    const best = orderForLessWaiting(
      ids,
      Object.fromEntries(songs.map((s) => [s.id, s.parts]))
    )
    const minutes =
      Math.round((best.saved * durationMinutes) / songs.length / 5) * 5
    setShortened({ before: ids, after: best.songIds, minutes })
    if (best.saved > 0) onReorder(best.songIds)
  }
  const result =
    shortened && shortened.after.join() === ids.join() ? shortened : null
  const improved =
    result !== null && result.before.join() !== result.after.join()

  return (
    <section aria-labelledby="run-order">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id="run-order" className="text-lg font-semibold">
          {canFold ? (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? listId : undefined}
              onClick={() => setUnfolded(!unfolded)}
              className="flex min-h-11 items-center gap-2 rounded-sm text-left"
            >
              {order.title}
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-(--duration-base)",
                  isOpen && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>
          ) : (
            order.title
          )}
        </h3>
        {isOpen && songs.length > 2 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={lessWaiting}
          >
            {order.lessWaiting}
          </Button>
        )}
      </div>
      {!isOpen && (
        <p className="text-sm text-pretty text-muted-foreground">{order.why}</p>
      )}
      <div role="status">
        {isOpen && result && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
            {improved ? order.shortened(result) : order.alreadyBest}
            {improved && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="px-1"
                onClick={() => onReorder(result.before)}
              >
                {t.common.undo}
              </Button>
            )}
          </p>
        )}
      </div>
      <LiveRegion message={message} />

      {isOpen && (
        <listCode.Part
          id={listId}
          songs={songs}
          memberById={memberById}
          startLabels={startLabels}
          at={at}
          onMove={move}
          onDrop={put}
          meanwhile={
            <div id={listId} style={{ height: `${songs.length * 3.5}rem` }} />
          }
        />
      )}
    </section>
  )
}
