import { CalendarPlus, CalendarSearch, ChevronDown } from "lucide-react"
import { useRef, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { CopyButton } from "@/components/shared/copy-button"
import { DateStub } from "@/components/shared/date-stub"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { RehearsalDto, RehearsalWarning } from "@/contracts/api"
import { lineupSongIds, rehearsalWarnings } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useOpenRow } from "@/hooks/use-open-row"
import { useShowOver } from "@/hooks/use-show-over"
import { useViewParams } from "@/hooks/use-view-params"
import { useCameFrom } from "@/hooks/use-way-back"
import { chatLinks } from "@/lib/chat-links"
import { buildAnswersReminder } from "@/lib/chat-messages"
import { recentMove } from "@/lib/rehearsal-move"
import { isOn } from "@/lib/rehearsal-now"
import { sendMessage } from "@/lib/send-message"
import { cn } from "@/lib/utils"
import { toRemind } from "@/pages/show/rehearsals/answers"
import { toBooking } from "@/pages/show/rehearsals/bookings"
import { groupByDay, splitUpcoming } from "@/pages/show/rehearsals/group-by-day"
import { MonthOverview } from "@/pages/show/rehearsals/month-overview"
import { namesOf } from "@/pages/show/rehearsals/rehearsal-model"
import { RehearsalRow } from "@/pages/show/rehearsals/rehearsal-row"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { RunningRehearsal } from "@/pages/show/rehearsals/running-rehearsal"
import { useRehearsalActions } from "@/pages/show/rehearsals/use-rehearsal-actions"
import {
  useFreeTime,
  useOtherShows,
  useScheduleData,
} from "@/pages/show/rehearsals/use-schedule-data"
import { useTexts } from "@/texts"

type Scope = "mine" | "all"

/** The date beside its rehearsals. Very large text needs the whole width, so there it stands above them. */
const DAY =
  "flex gap-4 py-6 @max-[16rem]/day:flex-col @max-[16rem]/day:items-start @min-[26rem]/day:gap-6"

/** "When do I have to be where?" The show's rehearsals by day, with an answer for each. */
export default function RehearsalsPage() {
  const { spaceId = "" } = useParams()
  const { space, canManage } = useSpaceRoute()
  const data = useScheduleData(spaceId)
  const isOver = useShowOver(space)
  const t = useTexts("show")
  const { empty } = t.rehearsals
  if (!space) return null
  const canPlan = canManage && !isOver

  return (
    <QueryState
      isLoading={data.isLoading}
      isError={data.isError}
      hasData={data.hasData}
      what={t.rehearsals.what}
      onRetry={data.refetch}
      skeleton={<ListSkeleton />}
    >
      {data.rehearsals.length > 0 ? (
        <Schedule
          space={space}
          data={data}
          canManage={canManage}
          isOver={isOver}
        />
      ) : (
        <EmptyState
          kind={canPlan ? "first-run" : "waiting"}
          title={isOver ? empty.titleOver : empty.title}
          description={canPlan ? empty.plan : isOver ? empty.over : empty.wait}
          action={
            canPlan && (
              <div className="flex flex-wrap justify-center gap-2">
                <PlanButton spaceId={spaceId} />
                <SeeFreeTimeButton spaceId={spaceId} />
              </div>
            )
          }
        />
      )}
    </QueryState>
  )
}

function Schedule({
  space,
  data,
  canManage,
  isOver,
}: {
  space: NonNullable<ReturnType<typeof useSpaceRoute>["space"]>
  data: ReturnType<typeof useScheduleData>
  canManage: boolean
  /** The show has been played. */
  isOver: boolean
}) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const format = useFormat()
  const { timeZone } = format
  const now = useNow()
  const { view, setView } = useViewParams()
  const usual: Scope = canManage ? "all" : "mine"
  const choice = view.only === "mine" || view.only === "all" ? view.only : usual
  const { songById, memberById } = data
  const freeTime = useFreeTime(space, now)
  const others = useOtherShows(space.id, freeTime.busyByMember, canManage)
  const actions = useRehearsalActions({
    space,
    songById,
    memberById,
    // The row and its menu are gone: keep the keyboard on the page.
    onDeleted: () =>
      document.getElementById("main")?.focus({ preventScroll: true }),
  })

  const isMine = (r: RehearsalDto) =>
    memberId !== null && r.calledMemberIds.includes(memberId)
  const { upcoming, past } = splitUpcoming(data.rehearsals, now)
  // Whoever runs the show sees the one that is on, also when nobody called them.
  const running = canManage ? upcoming.filter((r) => isOn(r, now)) : []
  const ahead = upcoming.filter((r) => !running.includes(r))
  const mine = ahead.filter(isMine)
  // The filter earns its place only when it would hide something and leave something.
  const canFilter = mine.length > 0 && mine.length < ahead.length
  const visible = canFilter && choice === "mine" ? mine : ahead
  // Only show admins see the answers. For everybody else a link to them leads to the rehearsal.
  const answers = useOpenRow(
    "answers",
    data.isFetching ? undefined : data.rehearsals.map((r) => r.id)
  )
  const [showPast, setShowPast] = useState(false)
  // Then the past ones are all there is, and nobody has to unfold them.
  const isHistory = isOver && upcoming.length === 0
  const toChase = canManage
    ? ahead.filter((r) => toRemind(r, memberId).length > 0)
    : []
  const chasesAll = toChase.length === ahead.length
  const list = useRef<HTMLHeadingElement>(null)
  const bookings = [...data.rehearsals.map(toBooking), ...others.bookings]

  const warningsFor = (r: RehearsalDto): RehearsalWarning[] => {
    if (!canManage) return []
    const start = Date.parse(r.startsAt)
    const unanswered = (id: string) =>
      !r.replies.some((reply) => reply.memberId === id)
    return rehearsalWarnings(
      { ...toBooking(r), fullCast: r.fullCast, songIds: r.songIds },
      {
        others: bookings,
        slotsByMember: Object.fromEntries(freeTime.slotsByMember ?? []),
        now,
        showAt: Date.parse(space.eventAt),
      }
    ).flatMap((w): RehearsalWarning[] => {
      // It is booked and has begun: that is no mistake. The planner still says so.
      if (w.type === "in-past") return []
      if (w.type !== "not-free") return [w]
      // Unknown free time is no news, and neither is that of someone who already answered.
      if (!freeTime.slotsByMember || start >= freeTime.knownUntil) return []
      return [{ ...w, memberIds: w.memberIds.filter(unanswered) }]
    })
  }

  const ctx: RowContext = {
    now,
    showName: space.name,
    lineupIds: lineupSongIds(space.lineup),
    songById,
    memberById,
    showNames: others.showNames,
    slotsByMember: freeTime.slotsByMember,
    answers,
    manage: canManage
      ? {
          onSend: (r) => {
            const previous = recentMove(r, now)
            void sendMessage(actions.messageFor(r, previous))
          },
          onDelete: actions.requestDelete,
        }
      : null,
  }

  const showDay = (ymd: string) => {
    const day =
      document.getElementById(`day-${ymd}`) ??
      document.getElementById(`now-${running[0]?.id}`)
    day?.scrollIntoView({ block: "center" })
    day?.focus({ preventScroll: true })
  }

  const pastList = (
    <ol className="@container/day divide-y">
      {groupByDay(past, timeZone)
        .reverse()
        .map((group) => (
          <li key={group.ymd} className={DAY}>
            <DateStub iso={group.items[0].startsAt} />
            <ul className="@container min-w-0 flex-1 divide-y @max-[16rem]/day:w-full">
              {group.items.map((r) => (
                <RehearsalRow key={r.id} rehearsal={r} ctx={ctx} />
              ))}
            </ul>
          </li>
        ))}
    </ol>
  )

  return (
    <>
      {running.map((r, i) => (
        <RunningRehearsal
          key={r.id}
          rehearsal={r}
          warnings={warningsFor(r)}
          ctx={ctx}
          toTheOthers={
            i === 0 &&
            ahead.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  list.current?.scrollIntoView({ block: "start" })
                  list.current?.focus({ preventScroll: true })
                }}
              >
                {t.rehearsals.others(ahead.length)}
              </Button>
            )
          }
        />
      ))}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-8 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0">
          {/* On a phone the main button stays next to the heading, which takes two lines if it has to. */}
          <header className="mb-6 flex flex-wrap items-center gap-3">
            <h2
              ref={list}
              tabIndex={-1}
              className="min-w-0 flex-1 basis-32 scroll-mt-20 font-poster text-section outline-none"
            >
              {isHistory
                ? t.units.rehearsals(past.length)
                : t.rehearsals.toGo(visible.length)}
            </h2>
            {canFilter && (
              <ToggleGroup
                aria-label={t.rehearsals.filter}
                className="max-sm:order-1"
                spacing={1}
                value={[choice]}
                onValueChange={([next]) =>
                  next && setView({ only: next === usual ? null : next })
                }
              >
                <ToggleGroupItem value="mine">
                  {t.rehearsals.mine}
                </ToggleGroupItem>
                <ToggleGroupItem value="all">
                  {t.rehearsals.all}
                </ToggleGroupItem>
              </ToggleGroup>
            )}
            {canManage && !isOver && (
              <>
                <SeeFreeTimeButton
                  spaceId={space.id}
                  className="max-sm:order-1"
                />
                <PlanButton spaceId={space.id} />
              </>
            )}
            {toChase.length > 1 && (
              <div className="basis-full max-sm:order-1">
                <CopyButton
                  what={t.shared.send.reminderFor({
                    rehearsals: toChase.length,
                    all: chasesAll,
                  })}
                  size="default"
                  className="h-auto min-h-10 max-w-full shrink py-2 whitespace-normal pointer-coarse:min-h-11"
                  text={buildAnswersReminder(t, {
                    showName: space.name,
                    rehearsals: toChase.map((r) => ({
                      when: format.when(r.startsAt, r.endsAt),
                      names: namesOf(t, toRemind(r, memberId), memberById),
                    })),
                    link: chatLinks.rehearsals(space.id),
                  })}
                />
              </div>
            )}
          </header>

          <ol className="@container/day divide-y">
            {groupByDay(visible, timeZone).map((group) => (
              <li
                key={group.ymd}
                id={`day-${group.ymd}`}
                tabIndex={-1}
                className={cn(DAY, "outline-none first:pt-0")}
              >
                <DateStub iso={group.items[0].startsAt} />
                <ul className="@container min-w-0 flex-1 divide-y @max-[16rem]/day:w-full">
                  {group.items.map((r) => (
                    <RehearsalRow
                      key={r.id}
                      rehearsal={r}
                      warnings={warningsFor(r)}
                      isNext={r.id === mine[0]?.id}
                      ctx={ctx}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          {isHistory && pastList}
          {past.length > 0 && !isHistory && (
            <details
              className="group mt-6 border-t"
              open={showPast || past.some((r) => r.id === answers.open)}
              onToggle={(event) => setShowPast(event.currentTarget.open)}
            >
              <summary className="flex min-h-14 list-none items-center gap-2 font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                {t.rehearsals.past(past.length)}
                <ChevronDown
                  className="size-4 transition-transform duration-(--duration-base) group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              {pastList}
            </details>
          )}
        </div>

        {!isOver && (
          <aside
            aria-label={t.rehearsals.calendar.label}
            className="max-xl:hidden"
          >
            <div className="sticky top-20">
              <MonthOverview
                space={space}
                rehearsals={[...running, ...visible]}
                memberId={memberId}
                now={now}
                onPickDay={showDay}
              />
            </div>
          </aside>
        )}
      </div>
      {actions.dialog}
    </>
  )
}

function PlanButton({ spaceId }: { spaceId: string }) {
  const { common } = useTexts()
  const cameFrom = useCameFrom()
  return (
    <Button
      nativeButton={false}
      render={
        <Link to={`/app/shows/${spaceId}/rehearsals/new`} state={cameFrom} />
      }
    >
      <CalendarPlus data-icon="inline-start" aria-hidden="true" />
      {common.planRehearsal}
    </Button>
  )
}

/** The planner again, where it says how many are free in every hour. */
function SeeFreeTimeButton({
  spaceId,
  className,
}: {
  spaceId: string
  className?: string
}) {
  const { rehearsals: t } = useTexts("show")
  const cameFrom = useCameFrom()
  return (
    <Button
      variant="outline"
      className={className}
      nativeButton={false}
      render={
        <Link
          to={`/app/shows/${spaceId}/rehearsals/new?view=hours`}
          state={cameFrom}
        />
      }
    >
      <CalendarSearch data-icon="inline-start" aria-hidden="true" />
      {t.seeFreeTime}
    </Button>
  )
}

function ListSkeleton() {
  return (
    <div className="grid gap-8">
      <Skeleton className="h-10 w-44" />
      {[1, 2, 3].map((row) => (
        <div key={row} className="flex gap-4 md:gap-6">
          <Skeleton className="h-16 w-12" />
          <Skeleton className="h-32 flex-1" />
        </div>
      ))}
    </div>
  )
}
