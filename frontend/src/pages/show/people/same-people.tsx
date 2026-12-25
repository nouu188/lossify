import { useState } from "react"

import { useLazyListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { Toggle } from "@/components/ui/toggle"
import type { SpaceSummaryDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** One tap ticks everybody from another show who can still be added. One more unticks them. */
export function SamePeople({
  shows,
  canAdd,
  picked,
  onPick,
  onUnpick,
}: {
  shows: SpaceSummaryDto[]
  /** Club members who are not in this show yet. */
  canAdd: (memberId: string) => boolean
  picked: string[]
  onPick: (ids: string[]) => void
  onUnpick: (ids: string[]) => void
}) {
  const t = useTexts("show")
  const words = t.people.add
  const [getMembers] = useLazyListSpaceMembersQuery()
  /** Whom a tap on a show has ticked. */
  const [tapped, setTapped] = useState<Record<string, string[]>>({})
  /** The show that was tapped although nobody from it is left to add. */
  const [allIn, setAllIn] = useState<string | null>(null)

  const tickedOf = (show: SpaceSummaryDto) =>
    (tapped[show.id] ?? []).filter((id) => picked.includes(id))

  const toggle = async (show: SpaceSummaryDto) => {
    setAllIn(null)
    const ticked = tickedOf(show)
    if (ticked.length > 0) return onUnpick(ticked)
    try {
      const members = await getMembers(show.id, true).unwrap()
      const ids = members.map((m) => m.memberId).filter(canAdd)
      if (ids.length === 0) return setAllIn(show.name)
      setTapped((before) => ({ ...before, [show.id]: ids }))
      onPick(ids)
    } catch (error) {
      notify.failed(error, words.sameFailed({ show: show.name }), {
        retry: () => void toggle(show),
      })
    }
  }

  return (
    <div className="grid gap-2">
      <div
        role="group"
        aria-labelledby="same-people"
        className="grid grid-cols-[minmax(0,1fr)] gap-1.5 sm:flex sm:flex-wrap sm:items-center"
      >
        <span id="same-people" className="text-sm text-muted-foreground">
          {words.sameAs}
        </span>
        {shows.map((show) => {
          const ticked = tickedOf(show).length
          return (
            <Toggle
              key={show.id}
              variant="outline"
              pressed={ticked > 0}
              onPressedChange={() => void toggle(show)}
              className="h-auto max-w-full justify-start gap-2 py-1.5 pl-2 text-left whitespace-normal"
            >
              <CoverThumb cover={show.cover} size="xs" />
              <span className="min-w-0 break-words">
                {show.name}
                <span className="sr-only">, </span>
              </span>
              {/* As long before the tap as after it, so that nothing under the finger moves. */}
              <span className="font-normal text-muted-foreground max-sm:ms-auto">
                {ticked > 0
                  ? words.samePicked(ticked)
                  : t.units.people(show.memberCount)}
              </span>
            </Toggle>
          )
        })}
      </div>
      <p role="status" className="text-sm empty:hidden">
        {allIn !== null && words.sameAllIn({ show: allIn })}
      </p>
    </div>
  )
}
