import { Link } from "react-router-dom"

import { useGetClubOverviewQuery } from "@/app/api/endpoints/club"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { ClubOverviewDto, SpaceSummaryDto } from "@/contracts/api"
import { coverFor } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { cn } from "@/lib/utils"
import { firstSteps } from "@/pages/club/overview/first-steps"
import {
  CalmPoster,
  NeedPoster,
  ShowDayPoster,
  StepPoster,
} from "@/pages/club/overview/lead-poster"
import { NeedList } from "@/pages/club/overview/need-list"
import { canWait, needsOf, type Need } from "@/lib/needs"
import { ShowRows } from "@/pages/club/overview/show-rows"
import { StepList } from "@/pages/club/overview/step-list"
import { useTexts } from "@/texts"

/** "What needs me?" The most urgent thing first, over all shows this person looks after, each with its one action. */
export default function OverviewPage() {
  const { overview: t } = useTexts("club")
  const { workspaceId } = useSession()
  const wid = workspaceId ?? ""
  const query = useGetClubOverviewQuery(wid, { skip: !wid })
  const spaces = useListSpacesQuery(wid, { skip: !wid })

  return (
    <QueryState
      isLoading={query.isLoading || spaces.isLoading}
      isError={query.isError || spaces.isError}
      hasData={query.data !== undefined && spaces.data !== undefined}
      what={t.what}
      onRetry={() => {
        void query.refetch()
        void spaces.refetch()
      }}
      skeleton={
        <div className={COLUMNS}>
          <Skeleton className="h-64 rounded-cover max-md:-mx-4 max-md:-mt-6" />
          <Skeleton className={cn("h-72", BESIDE)} />
          <Skeleton className="h-48" />
        </div>
      }
    >
      {query.data && spaces.data && (
        <Overview wid={wid} overview={query.data} spaces={spaces.data} />
      )}
    </QueryState>
  )
}

/** Phone: poster, what else is open, the shows. Laptop: poster and shows on the left, what else is open beside them. */
const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]"
const BESIDE = "lg:col-start-2 lg:row-span-2 lg:row-start-1"

/** The steps of a new club already say these. */
const SAID_BY_STEPS: Need["kind"][] = [
  "lineup",
  "no-show",
  "no-parts",
  "in-no-show",
  "invited",
]

function Overview({
  wid,
  overview,
  spaces,
}: {
  wid: string
  overview: ClubOverviewDto
  spaces: SpaceSummaryDto[]
}) {
  const t = useTexts("club")
  const { memberId, membership } = useSession()
  const format = useFormat()
  const now = useNow()
  const { shows, scope } = overview
  const clubCover = coverFor(membership?.workspaceName ?? "")
  const steps = firstSteps(t, overview, spaces)
  const needs = needsOf(t, overview, {
    now,
    format,
    meId: memberId,
  }).filter((need) => !steps || !SAID_BY_STEPS.includes(need.kind))

  if (shows.length === 0 && scope === "shows")
    return (
      <EmptyState
        kind="waiting"
        title={t.shows.noneAhead}
        description={t.overview.nothingAhead}
        action={
          <Button nativeButton={false} render={<Link to="/app/shows" />}>
            {t.shows.seeAll}
          </Button>
        }
      />
    )

  const today = shows.find(
    ({ space }) => format.daysUntil(space.eventAt, now) === 0
  )?.space
  const first = needs.at(0)
  const urgent = first && !canWait(first) ? first : undefined
  const poster = today ? (
    <ShowDayPoster show={today} />
  ) : steps ? (
    <StepPoster wid={wid} steps={steps} clubCover={clubCover} />
  ) : urgent ? (
    <NeedPoster need={urgent} clubCover={clubCover} />
  ) : (
    // Without a show there is always something urgent: planning one.
    <CalmPoster show={shows[0].space} waiting={needs.length > 0} />
  )
  const onPoster = !today && !steps && urgent !== undefined
  const others = onPoster ? needs.slice(1) : needs

  if (!steps && others.length === 0)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
        {poster}
        <ShowRows shows={shows} scope={scope} />
      </div>
    )
  return (
    <div className={COLUMNS}>
      {poster}
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] content-start gap-10",
          BESIDE
        )}
      >
        {steps && <StepList steps={steps} />}
        <NeedList
          needs={others}
          clubCover={clubCover}
          manyShows={shows.length > 1}
        />
      </div>
      <ShowRows shows={shows} scope={scope} />
    </div>
  )
}
