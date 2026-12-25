import { useState } from "react"
import { Link } from "react-router-dom"

import {
  useGetClubOverviewQuery,
  useGetClubStatsQuery,
} from "@/app/api/endpoints/club"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { EmptyState } from "@/components/states/empty-state"
import { LiveRegion } from "@/components/states/live-region"
import { QueryState } from "@/components/states/query-state"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { ClubStatsDto, StatsRange } from "@/contracts/api"
import { STATS_BINS } from "@/contracts/constants"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { needsOf, type Need } from "@/lib/needs"
import { cn } from "@/lib/utils"
import { FreeTimeChart } from "@/pages/club/charts/free-time-chart"
import { LoadChart } from "@/pages/club/charts/load-chart"
import {
  AiChart,
  JoinedChart,
  RehearsalsChart,
} from "@/pages/club/charts/over-time"
import { PartsChart } from "@/pages/club/charts/parts-chart"
import { ReadinessChart } from "@/pages/club/charts/readiness-chart"
import {
  aiAnswer,
  joinedAnswer,
  rehearsalsAnswer,
} from "@/pages/club/charts/sentences"
import { firstSteps } from "@/pages/club/overview/first-steps"
import { useTexts } from "@/texts"

/** Otherwise three of the four charts would be empty for the same reason. */
const hasSongsAhead = ({ readiness, load, parts }: ClubStatsDto) =>
  readiness.length > 0 || load.length > 0 || parts.some((p) => p.songs > 0)

/** What has to be there first: a show, songs in it, and people on them. */
const BEFORE_CHARTS: Need["kind"][] = ["no-show", "lineup", "crew", "people"]

/** Nobody but the founder, no rehearsal and no message to the AI: there is no time to look back on. */
const hasPast = ({ joined, rehearsals, ai }: ClubStatsDto) =>
  !joined ||
  joined[joined.length - 1].total > 1 ||
  rehearsals.some((bin) => bin.rehearsals > 0) ||
  (ai?.bins.some((bin) => bin.messages > 0) ?? false)

/** One question after another, each with its answer in words. For club admins, and for people who run shows. */
export default function ChartsPage() {
  const { charts: t } = useTexts("club")
  const { workspaceId } = useSession()
  const [range, setRange] = useState<StatsRange>("weeks")
  const query = useGetClubStatsQuery(
    { wid: workspaceId ?? "", range },
    { skip: !workspaceId, refetchOnMountOrArgChange: true }
  )
  // `data` keeps the last answer while another range loads.
  const stats = query.data

  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      hasData={stats !== undefined}
      what={t.what}
      onRetry={() => void query.refetch()}
      skeleton={
        <div className="grid gap-10">
          <Skeleton className="h-72" />
          <Skeleton className="h-96" />
        </div>
      }
    >
      {stats && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-14 md:gap-16">
          <RightNow stats={stats} />
          {hasPast(stats) && (
            <OverTime
              stats={stats}
              range={range}
              onRange={setRange}
              isLoading={query.isFetching && stats.range !== range}
              failed={query.isError && stats.range !== range}
              onRetry={() => void query.refetch()}
            />
          )}
        </div>
      )}
    </QueryState>
  )
}

function RightNow({ stats }: { stats: ClubStatsDto }) {
  const { charts: t } = useTexts("club")
  const { scope } = stats
  return (
    <section aria-labelledby="right-now">
      <h2 id="right-now" className="font-poster text-title">
        {t.rightNow}
      </h2>
      {!hasSongsAhead(stats) ? (
        <>
          <NoSongsAhead />
          {stats.freeTime.marked > 0 && <FreeTimeChart stats={stats} />}
        </>
      ) : (
        <div className="mt-6 divide-y">
          <ReadinessChart shows={stats.readiness} scope={scope} />
          <FreeTimeChart stats={stats} />
          <PartsChart parts={stats.parts} scope={scope} />
          <LoadChart
            load={stats.load}
            withoutSong={stats.withoutSong}
            scope={scope}
          />
        </div>
      )}
    </section>
  )
}

/** Why there is nothing to count, and the same way on as on the overview. */
function NoSongsAhead() {
  const { workspaceId, memberId } = useSession()
  const t = useTexts("club")
  const format = useFormat()
  const now = useNow()
  const wid = workspaceId ?? ""
  const { data: overview } = useGetClubOverviewQuery(wid, { skip: !wid })
  const { data: spaces } = useListSpacesQuery(wid, { skip: !wid })
  if (!overview || !spaces) return <div className="h-72" />

  const step = firstSteps(t, overview, spaces)?.find((s) => !s.done)?.action
  const need = needsOf(t, overview, { now, format, meId: memberId }).find(
    ({ kind }) => BEFORE_CHARTS.includes(kind)
  )
  const { title, action } = step
    ? { title: t.charts.nothingAhead.newClub, action: step }
    : need && "to" in need.action
      ? {
          title: need.show
            ? t.charts.nothingAhead.showNeeds({
                show: need.show.name,
                need: need.title,
              })
            : need.title,
          action: need.action,
        }
      : {
          title: t.charts.nothingAhead.noShow,
          action: { label: t.charts.nothingAhead.seeShows, to: "/app/shows" },
        }
  return (
    <EmptyState
      kind="first-run"
      title={title}
      description={t.charts.nothingAhead.why}
      action={
        <Button nativeButton={false} render={<Link to={action.to} />}>
          {action.label}
        </Button>
      }
    />
  )
}

function OverTime({
  stats,
  range,
  onRange,
  isLoading,
  failed,
  onRetry,
}: {
  stats: ClubStatsDto
  range: StatsRange
  onRange: (next: StatsRange) => void
  isLoading: boolean
  failed: boolean
  onRetry: () => void
}) {
  const { charts: t, common } = useTexts("club")
  const dimmed = useDelayedPending(isLoading, 150, 0)
  const period = { range: stats.range, bins: STATS_BINS[stats.range] }
  const hasBars = [
    rehearsalsAnswer(t, stats.rehearsals, period, stats.scope),
    stats.joined && joinedAnswer(t, stats.joined, period),
    stats.ai && aiAnswer(t, stats.ai, period),
  ].some((answer) => answer?.headline !== undefined)
  return (
    <section aria-labelledby="over-time" aria-busy={isLoading}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 print:break-after-avoid">
        <div>
          <h2 id="over-time" className="font-poster text-title">
            {t.overTime}
          </h2>
          {hasBars && (
            <p className="mt-1 text-muted-foreground">{t.bars[stats.range]}</p>
          )}
        </div>
        <ToggleGroup
          data-print="hide"
          aria-label={t.howFar}
          variant="segmented"
          size="sm"
          spacing={1}
          value={[range]}
          onValueChange={([next]) => next && onRange(next as StatsRange)}
        >
          <ToggleGroupItem value="weeks">
            {t.weeks(STATS_BINS.weeks)}
          </ToggleGroupItem>
          <ToggleGroupItem value="months">
            {t.months(STATS_BINS.months)}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <LiveRegion message={isLoading ? common.loading : ""} />
      {failed ? (
        <RegionError
          what={t.whatPeriod({ range, bins: STATS_BINS[range] })}
          onRetry={onRetry}
          className="mt-6"
        />
      ) : (
        <div
          className={cn(
            "mt-6 divide-y transition-opacity duration-(--duration-base)",
            dimmed && "opacity-50"
          )}
        >
          <RehearsalsChart
            bins={stats.rehearsals}
            range={stats.range}
            scope={stats.scope}
          />
          {stats.joined && (
            <JoinedChart bins={stats.joined} range={stats.range} />
          )}
          {stats.ai && <AiChart ai={stats.ai} range={stats.range} />}
        </div>
      )}
    </section>
  )
}
