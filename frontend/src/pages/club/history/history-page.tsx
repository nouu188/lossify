import { Fragment, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { useGetClubHistoryInfiniteQuery } from "@/app/api/endpoints/club"
import { useSession } from "@/app/session/use-session"
import { PendingButton } from "@/components/shared/pending-button"
import { EmptyState } from "@/components/states/empty-state"
import { LiveRegion } from "@/components/states/live-region"
import { QueryState } from "@/components/states/query-state"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { ClubEventDto } from "@/contracts/api"
import { CLUB_EVENT_GROUPS, type ClubEventGroup } from "@/contracts/constants"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useViewParams } from "@/hooks/use-view-params"
import { cn } from "@/lib/utils"
import {
  dayTitle,
  groupByDay,
  historyEntry,
  isKnownEvent,
  type Piece,
} from "@/pages/club/history/history-sentence"
import { useTexts } from "@/texts"

const FILTERS = ["all", "people", "shows", "club"] as const

const isGroup = (value: string | null): value is ClubEventGroup =>
  value !== null && value in CLUB_EVENT_GROUPS

/** Who did what in the club, as sentences, newest first. For club admins. */
export default function HistoryPage() {
  const { history: t } = useTexts("club")
  const { workspaceId } = useSession()
  const { view, setView } = useViewParams()
  const asked = view.group ?? null
  const group = isGroup(asked) ? asked : null
  const query = useGetClubHistoryInfiniteQuery(
    { wid: workspaceId ?? "", group },
    { skip: !workspaceId, refetchOnMountOrArgChange: true }
  )
  const filterTo = (value: string | null) =>
    setView({ group: isGroup(value) ? value : null })

  // `data` keeps the old list while another filter loads.
  const switching = query.currentData === undefined && query.isFetching
  const dimmed = useDelayedPending(switching, 150, 0)
  const events = (query.data?.pages ?? [])
    .flatMap((page) => page.events)
    .filter(isKnownEvent)

  // Then there is nothing to filter either.
  if (!group && query.currentData?.pages.every((page) => !page.events.length))
    return (
      <EmptyState kind="waiting" title={t.empty} description={t.emptyMore} />
    )

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-pretty text-muted-foreground">{t.intro}</p>
        <ToggleGroup
          aria-label={t.showOnly}
          size="sm"
          spacing={1}
          className="-mx-1 max-sm:gap-0 max-sm:[&_button]:px-2"
          value={[group ?? "all"]}
          onValueChange={([value]) => value && filterTo(value)}
        >
          {FILTERS.map((value) => (
            <ToggleGroupItem key={value} value={value}>
              {t.filters[value]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="mt-7">
        <QueryState
          isLoading={query.isLoading}
          isError={query.isError}
          hasData={query.data !== undefined}
          what={t.what}
          onRetry={() => void query.refetch()}
          skeleton={<Skeleton className="h-96" />}
        >
          {query.isError && query.currentData === undefined ? (
            <RegionError
              what={t.whatPart}
              onRetry={() => void query.refetch()}
            />
          ) : events.length === 0 ? (
            group && (
              <EmptyState
                kind="no-results"
                title={t.nothing[group]}
                action={
                  <Button variant="outline" onClick={() => filterTo(null)}>
                    {t.showEverything}
                  </Button>
                }
              />
            )
          ) : (
            <div
              aria-busy={switching}
              className={cn(
                "transition-opacity duration-(--duration-base)",
                dimmed && "opacity-50"
              )}
            >
              <Entries
                key={group ?? "all"}
                events={events}
                hasOlder={query.hasNextPage}
                loading={query.isFetchingNextPage}
                failed={query.isFetchNextPageError}
                onOlder={() => void query.fetchNextPage()}
              />
            </div>
          )}
        </QueryState>
      </div>
    </div>
  )
}

function Entries({
  events,
  hasOlder,
  loading,
  failed,
  onOlder,
}: {
  events: ClubEventDto[]
  hasOlder: boolean
  loading: boolean
  failed: boolean
  onOlder: () => void
}) {
  const { history: t, common } = useTexts("club")
  const format = useFormat()
  const now = useNow()
  const list = useRef<HTMLDivElement>(null)
  /** How many there were when older ones were asked for. */
  const [askedAt, setAskedAt] = useState<number | null>(null)
  const arrived = askedAt !== null && events.length > askedAt

  // They appear where the button was. The keyboard goes on there, at the first of them, and the page stays put.
  useEffect(() => {
    if (arrived)
      list.current
        ?.querySelectorAll<HTMLElement>("[data-entry]")
        .item(askedAt)
        ?.focus({ preventScroll: true })
  }, [arrived, askedAt])

  return (
    <div ref={list}>
      {groupByDay(events, format).map((day) => (
        <section
          key={day.at}
          className="gap-x-6 border-t py-4 first:border-t-0 first:pt-0 sm:grid sm:grid-cols-[7rem_minmax(0,1fr)]"
        >
          <h2 className="font-poster text-lg leading-snug sm:pt-1.5">
            <time dateTime={day.at}>{dayTitle(t, day.at, format, now)}</time>
          </h2>
          <ul>
            {day.events.map((event) => (
              <Entry key={event.id} event={event} />
            ))}
          </ul>
        </section>
      ))}
      <LiveRegion
        message={arrived ? t.olderCame(events.length - askedAt) : ""}
      />
      {failed && !loading ? (
        <RegionError what={t.whatOlder} className="mt-6" onRetry={onOlder} />
      ) : hasOlder ? (
        <PendingButton
          variant="outline"
          className="mt-6"
          pending={loading}
          pendingLabel={common.loading}
          onClick={() => {
            setAskedAt(events.length)
            onOlder()
          }}
        >
          {t.showOlder}
        </PendingButton>
      ) : (
        askedAt !== null && (
          <p className="mt-6 text-sm text-muted-foreground">{t.end}</p>
        )
      )}
    </div>
  )
}

function Entry({ event }: { event: ClubEventDto }) {
  const { history: t } = useTexts("club")
  const format = useFormat()
  const { sentence, details } = historyEntry(t, event, format)
  return (
    <li
      data-entry
      tabIndex={-1}
      className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 rounded-lg py-1.5 outline-none focus-visible:bg-muted"
    >
      <time dateTime={event.at} className="text-muted-foreground">
        {format.time(event.at)}
      </time>
      <div className="min-w-0 break-words">
        <p className="text-pretty">
          <Pieces of={sentence} />
        </p>
        {details.map((line, i) => (
          <p key={i} className="text-sm text-pretty text-muted-foreground">
            <Pieces of={line} />
          </p>
        ))}
      </div>
    </li>
  )
}

/** Names stand apart from our words, and one written right to left cannot turn the words around it. */
function Pieces({ of }: { of: Piece[] }) {
  return of.map((piece, i) => {
    if (typeof piece === "string") return piece
    const name = <bdi className="font-semibold">{piece.name}</bdi>
    return piece.to ? (
      <Link
        key={i}
        to={piece.to}
        className="py-2 underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
      >
        {name}
      </Link>
    ) : (
      <Fragment key={i}>{name}</Fragment>
    )
  })
}
