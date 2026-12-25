import { useId, useState } from "react"

import { FoldButton } from "@/components/charts/fold-button"
import { CoverThumb } from "@/components/shared/cover-thumb"
import type { Cover } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { NeedActions } from "@/pages/club/overview/need-button"
import { canWait, type Need } from "@/lib/needs"
import { useTexts } from "@/texts"

/** An evening's worth. The rest is one tap away. */
const FOLDED = 4

/** Only what is about a rehearsal can be there twice for one show, each time about another one. */
const keyOf = ({ kind, show, action, about }: Need) =>
  `${kind}-${show?.id}-${about ?? ("to" in action ? action.to : "")}`

/**
 * What else is open: the four most urgent things in full, the rest behind a button, by show. What can wait stays
 * folded away while something else is due.
 */
export function NeedList({
  needs,
  clubCover,
  manyShows,
}: {
  needs: Need[]
  clubCover: Cover
  /** With a single one, its cover and name on every row would say nothing. */
  manyShows: boolean
}) {
  const { open: t } = useTexts("club").overview
  const [all, setAll] = useState(false)
  if (needs.length === 0) return null
  const due = needs.filter((need) => !canWait(need))
  const first = (due.length > 0 ? due : needs).slice(0, FOLDED)
  const rest = needs.slice(first.length)
  // One more row is no longer than the button that hides it.
  const foldable = rest.length > 1
  const groups = groupByShow(rest)

  const rows = (list: Need[]) => (
    <ul className="mt-1 divide-y">
      {list.map((need) => (
        <NeedRow
          key={keyOf(need)}
          need={need}
          cover={manyShows ? (need.show?.cover ?? clubCover) : undefined}
        />
      ))}
    </ul>
  )

  return (
    <section aria-labelledby="open-things">
      <h2
        id="open-things"
        tabIndex={-1}
        className="font-poster text-section outline-none"
      >
        {due.length > 0 ? t.due : t.waiting}
      </h2>
      {rows(foldable && (manyShows || !all) ? first : needs)}
      {foldable && (
        <FoldButton
          open={all}
          all={
            rest.every(canWait)
              ? t.moreWaiting(rest.length)
              : groups.length > 1 && manyShows
                ? t.moreByShow(rest.length)
                : t.more(rest.length)
          }
          onChange={setAll}
        />
      )}
      {all && foldable && manyShows && (
        <ul className="mt-3 divide-y">
          {groups.map((group) => (
            <ShowNeeds
              key={group[0].show?.id ?? "club"}
              needs={group}
              clubCover={clubCover}
              foldWaiting={due.length > 0}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/** In the order of the most urgent thing of each show. */
function groupByShow(needs: Need[]): Need[][] {
  const groups = new Map<string | undefined, Need[]>()
  for (const need of needs) {
    const id = need.show?.id
    groups.set(id, [...(groups.get(id) ?? []), need])
  }
  return [...groups.values()]
}

function NeedRow({ need, cover }: { need: Need; cover?: Cover }) {
  const id = useId()
  const { open: t } = useTexts("club").overview
  const format = useFormat()
  return (
    <li className="flex gap-3.5 py-4">
      {cover && <CoverThumb cover={cover} size="sm" className="mt-0.5" />}
      <div className="min-w-0 flex-1">
        <h3 id={id} className="leading-snug font-semibold text-pretty">
          {need.title}
        </h3>
        <p className="mt-0.5 text-sm text-pretty break-words text-muted-foreground">
          {cover && need.show && (
            <span className="text-foreground">
              {t.show({
                show: need.show.name,
                days: format.daysUntil(need.show.eventAt),
              })}{" "}
            </span>
          )}
          {need.why}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <NeedActions
            need={need}
            variant="outline"
            size="sm"
            aria-describedby={id}
          />
        </div>
      </div>
    </li>
  )
}

/** One show with the short version of what is open in it. */
function ShowNeeds({
  needs,
  clubCover,
  foldWaiting,
}: {
  needs: Need[]
  clubCover: Cover
  foldWaiting: boolean
}) {
  const { open: t } = useTexts("club").overview
  const format = useFormat()
  const [all, setAll] = useState(false)
  const { show } = needs[0]
  const waiting = needs.filter(canWait)
  const foldable = foldWaiting && waiting.length > 1
  const shown = foldable && !all ? needs.slice(0, -waiting.length) : needs
  return (
    <li className="flex gap-3.5 py-4">
      <CoverThumb
        cover={show?.cover ?? clubCover}
        size="sm"
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <h3 className="leading-snug font-semibold break-words">
          {show?.name ?? t.club}
        </h3>
        {show && (
          <p className="text-sm text-muted-foreground">
            {format.countdown(show.eventAt)}
          </p>
        )}
        {shown.length > 0 && (
          <ul className="mt-1.5">
            {shown.map((need) => (
              <NeedLine key={keyOf(need)} need={need} />
            ))}
          </ul>
        )}
        {foldable && (
          <FoldButton
            open={all}
            all={t.moreWaiting(waiting.length)}
            onChange={setAll}
            className="mt-2"
          />
        )}
      </div>
    </li>
  )
}

function NeedLine({ need }: { need: Need }) {
  const id = useId()
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-1.5">
      <p id={id} className="min-w-0 flex-[1_1_11rem] text-sm text-pretty">
        {need.title}
      </p>
      <NeedActions
        need={need}
        variant="outline"
        size="sm"
        aria-describedby={id}
      />
    </li>
  )
}
