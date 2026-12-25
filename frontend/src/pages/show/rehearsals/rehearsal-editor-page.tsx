import { lazy, Suspense, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"

import { useGetWorkspaceQuery } from "@/app/api/endpoints/workspace"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { InkScope } from "@/components/shared/ink-scope"
import { Page } from "@/components/shared/page-header"
import { PageState } from "@/components/states/page-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isOverForAdmins, lineupSongIds, showNeeds } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useShowOver } from "@/hooks/use-show-over"
import { isNotFound } from "@/lib/problem"
import { Planner, type Again } from "@/pages/show/rehearsals/planner/planner"
import {
  useFreeTime,
  useOtherShows,
  useScheduleData,
} from "@/pages/show/rehearsals/use-schedule-data"
import { useTexts } from "@/texts"

const ShowFormDialog = lazy(() => import("@/pages/show/show-form-dialog"))

/** Plan or edit a rehearsal (show admins). Loads everything first, then mounts the form once. */
export default function RehearsalEditorPage() {
  const { spaceId = "", rehearsalId } = useParams()
  const [params] = useSearchParams()
  const { space, canManage, error, refetch } = useSpaceRoute()
  const { workspaceId, memberId, timezone, isClubAdmin } = useSession()
  const t = useTexts("show")
  const { planner } = t
  const now = useNow()
  const format = useFormat()
  const isOver = useShowOver(space)
  const [editing, setEditing] = useState(false)
  const [changedDate, setChangedDate] = useState(false)
  const [again, setAgain] = useState<Again>()
  const [round, setRound] = useState(0)
  const data = useScheduleData(spaceId)
  const freeTime = useFreeTime(space, now)
  const others = useOtherShows(spaceId, freeTime.busyByMember, canManage)
  const workspace = useGetWorkspaceQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })

  // Also when it was open before: then the names and free time of the show are still in memory.
  if (error && isNotFound(error)) return <PageState kind="gone" />
  if (error && !space) {
    return (
      <PageState
        kind="unavailable"
        action={
          <Button onClick={() => void refetch()}>{t.common.retry}</Button>
        }
      />
    )
  }

  const back = (
    <Button
      variant="outline"
      nativeButton={false}
      render={<Link to={`/app/shows/${spaceId}/rehearsals`} />}
    >
      {planner.backToRehearsals}
    </Button>
  )
  if (space && !canManage)
    return (
      <PageState
        kind="forbidden"
        title={planner.adminsOnly}
        description={planner.adminsOnlyWhy}
        action={back}
      />
    )

  if (space && isOver && !rehearsalId) {
    const mayMove =
      isClubAdmin || !isOverForAdmins(Date.parse(space.eventAt), now)
    return (
      <>
        <PageState
          kind="gone"
          title={planner.showOver}
          description={planner.showOverWhy({
            show: space.name,
            day: format.dayOf(space.eventAt),
            mayMove,
          })}
          action={
            <>
              {mayMove && (
                <Button
                  onClick={() => {
                    setEditing(true)
                    setChangedDate(true)
                  }}
                >
                  {planner.changeDate}
                </Button>
              )}
              {back}
            </>
          }
        />
        {editing && workspaceId && (
          <Suspense>
            <ShowFormDialog
              open
              onOpenChange={setEditing}
              wid={workspaceId}
              space={space}
            />
          </Suspense>
        )}
      </>
    )
  }

  const rehearsal = data.rehearsals.find((r) => r.id === rehearsalId)
  if (rehearsalId && data.hasData && !rehearsal)
    return (
      <PageState
        kind="gone"
        title={planner.gone}
        description={planner.goneWhy}
        action={back}
      />
    )

  const ready = space !== undefined && data.hasData && !freeTime.isLoading
  const inLineup = lineupSongIds(space?.lineup ?? [])
  // "unplanned" comes from the Club area, which knows how many songs are left but not which.
  const songs = params.get("songs") ?? ""
  const askedFor =
    songs === "unplanned"
      ? showNeeds({
          lineup: space?.lineup ?? [],
          songs: [...data.songById.values()],
          members: [],
          rehearsals: data.rehearsals,
          withFreeTime: null,
          now,
        }).notRehearsed.map((song) => song.id)
      : songs.split(",")

  // From the club's charts: the hours when most people are free.
  const at = Date.parse(params.get("at") ?? "")

  return (
    <InkScope ink={space?.cover.ink}>
      <Page>
        <QueryState
          isLoading={!ready}
          isError={data.isError}
          hasData={ready}
          what={planner.what}
          onRetry={data.refetch}
          skeleton={
            <div className="grid gap-8">
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-80" />
            </div>
          }
        >
          {space && (
            <Planner
              key={`${rehearsalId ?? "new"}.${round}`}
              data={{
                space,
                rehearsal,
                rehearsals: data.rehearsals,
                otherShows: others.bookings,
                songById: data.songById,
                memberById: data.memberById,
                showNames: others.showNames,
                freeTime,
                meId: memberId,
                now,
                timeZone: timezone,
              }}
              prefillSongIds={askedFor.filter((id) => inLineup.includes(id))}
              prefillStart={at > now ? at : undefined}
              opensByHour={!rehearsalId && params.get("view") === "hours"}
              again={again}
              onAnother={(next) => {
                setAgain(next)
                setRound(round + 1)
              }}
              recentLocations={workspace.data?.recentLocations ?? []}
              takeFocus={changedDate}
            />
          )}
        </QueryState>
      </Page>
    </InkScope>
  )
}
