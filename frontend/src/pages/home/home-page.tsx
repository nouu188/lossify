import { useRef, useState, type ReactNode } from "react"
import { Navigate, Link } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useGetClubOverviewQuery } from "@/app/api/endpoints/club"
import { useGetHomeQuery } from "@/app/api/endpoints/home"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { EmptyState } from "@/components/states/empty-state"
import { LiveRegion } from "@/components/states/live-region"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  ClubOverviewDto,
  FreeTimeHelpDto,
  HomeBackstageDto,
  HomeDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useNow } from "@/hooks/use-now"
import { useOwnFreeTime } from "@/hooks/use-own-free-time"
import { useShortWait } from "@/hooks/use-short-wait"
import { openTimes, readyTimes } from "@/lib/polls"
import { isOn } from "@/lib/rehearsal-now"
import { cn } from "@/lib/utils"
import { HelpedNote } from "@/pages/availability/helped-note"
import { HomeBackstage } from "@/pages/home/home-backstage"
import { BetweenShows, LastShow, SayMine } from "@/pages/home/between-shows"
import { ChooseTimes } from "@/pages/home/choose-times"
import { asksSomething } from "@/pages/home/asks-something"
import { ComingUp } from "@/pages/home/coming-up"
import { GearLater, GearQuestions, GearSoon } from "@/pages/home/gear-to-bring"
import { pollsOnHome } from "@/pages/home/home-polls"
import { MySongs } from "@/pages/home/my-songs"
import { NeedsYou } from "@/pages/home/needs-you"
import { NextRehearsal, NextShow } from "@/pages/home/next-up"
import { useGearToBring } from "@/pages/home/use-gear-to-bring"
import { YourShows } from "@/pages/home/your-shows"
import { MyInvitations } from "@/pages/me/my-invitations"
import { sortShows } from "@/pages/shows/sort-shows"
import { hasBeenHere, needsWelcome } from "@/pages/welcome/welcome-state"
import { useTexts } from "@/texts"

/** "What is next, and am I ready for it?" Everything a member needs without opening a show. */
export default function HomePage() {
  const t = useTexts()
  const { workspaceId, membership, managesShows, memberId, isClubAdmin } =
    useSession()
  const now = useNow()
  const { timeZone } = useFormat()
  const query = useGetHomeQuery(workspaceId ?? "", { skip: !workspaceId })
  const data = query.data && withoutPast(query.data, now, timeZone)
  const isBetween = data?.shows.length === 0
  // Home itself only has what is ahead. The show before that is in the list of all of them.
  const all = useListSpacesQuery(workspaceId ?? "", {
    skip: !workspaceId || !isBetween,
  })
  const needs = useGetClubOverviewQuery(workspaceId ?? "", {
    skip: !workspaceId || !managesShows,
  })
  // What the shows need stands in the middle of the page: both appear together, or Home goes without it.
  const { waits, gaveUp } = useShortWait(data !== undefined && needs.isLoading)
  const overview = gaveUp || !managesShows ? undefined : needs.data
  // One button there fills in answers from it.
  const freeTime = useOwnFreeTime(
    pollsOnHome(data?.shows ?? [], memberId).some(
      ({ poll }) => openTimes(poll, memberId).length > 0
    )
  )
  const button = useShortWait(freeTime.isLoading)

  // Of a club admin without a show ahead it is known once the list of all shows is there.
  const isKnown = data && (!isBetween || !isClubAdmin || all.data)
  const runsShows = isClubAdmin && (!isBetween || !!all.data?.length)
  if (
    membership &&
    needsWelcome(membership) &&
    isKnown &&
    !hasBeenHere(data, runsShows)
  )
    return <Navigate to="/app/welcome" replace />

  return (
    <div className="mx-auto w-full max-w-6xl pb-dock md:px-8 md:pt-8">
      <title>{`${t.common.pages.home} · Lossify`}</title>
      <QueryState
        isLoading={query.isLoading || all.isLoading || waits || button.waits}
        isError={query.isError || all.isError}
        hasData={
          data !== undefined &&
          (!isBetween || all.data !== undefined) &&
          !waits &&
          !button.waits
        }
        what={t.home.yourShows}
        onRetry={() => {
          void query.refetch()
          if (isBetween) void all.refetch()
        }}
        skeleton={
          <div className="grid gap-8 max-md:px-4">
            <Skeleton className="h-72 rounded-cover" />
            <Skeleton className="h-48" />
          </div>
        }
      >
        {data &&
          (isBetween ? (
            <NothingOfMine
              shows={all.data ?? []}
              overview={overview}
              backstage={data.backstage}
              hasFreeTime={data.hasUpcomingAvailability}
              help={data.freeTimeHelp}
            />
          ) : (
            <HomeContent
              data={data}
              allShows={query.data?.shows.map(({ space }) => space) ?? []}
              overview={overview}
              freeTime={button.gaveUp ? null : freeTime.slots}
            />
          ))}
      </QueryState>
    </div>
  )
}

/** The server also has a show for a day after it is over, with songs that nobody has to practise anymore. */
function withoutPast(home: HomeDto, now: number, timeZone: string): HomeDto {
  const { upcoming } = sortShows(
    home.shows.map(({ space }) => space),
    now,
    timeZone
  )
  return {
    ...home,
    shows: home.shows.filter(
      ({ space, nextRehearsals }) =>
        nextRehearsals.length > 0 || upcoming.includes(space)
    ),
  }
}

/**
 * What others have to say to the reader. Another club asks: whoever is in one already comes here first, not to Me. An
 * admin has filled in their free time.
 */
function ForMe({
  help,
  className,
  children,
}: {
  help: FreeTimeHelpDto | null
  className?: string
  /** What needs an answer comes before what somebody has done for them. */
  children?: ReactNode
}) {
  const { freeTime } = useTexts()
  const invitations = useGetMeQuery().data?.invitations ?? []
  const [message, setMessage] = useState("")
  const place = useRef<HTMLDivElement>(null)
  useFocusAfterRemoval(invitations.length + (help ? 1 : 0), place)
  return (
    <>
      <div
        ref={place}
        tabIndex={-1}
        className={cn(
          // Empty it takes no room, but the keyboard can still go on from here.
          "grid grid-cols-[minmax(0,1fr)] gap-4 outline-none empty:absolute max-md:mx-4",
          className
        )}
      >
        <MyInvitations invitations={invitations} />
        {children}
        {help && (
          <HelpedNote
            help={help}
            onHome
            onAgreed={() => setMessage(freeTime.saved)}
          />
        )}
      </div>
      <LiveRegion message={message} />
    </>
  )
}

/** The reader is in no show that is still ahead. What comes first then: the club's next show, the last one, or none. */
function NothingOfMine({
  shows,
  overview,
  backstage,
  hasFreeTime,
  help,
}: {
  /** All that the reader can open. */
  shows: SpaceSummaryDto[]
  overview: ClubOverviewDto | undefined
  backstage: HomeBackstageDto | null
  hasFreeTime: boolean
  help: FreeTimeHelpDto | null
}) {
  const now = useNow()
  const { timeZone } = useFormat()
  const { upcoming, past } = sortShows(shows, now, timeZone)
  const [next] = upcoming
  const [last] = past
  // Also without a show ahead: somebody may have asked to join the club.
  const needs = (className?: string) =>
    overview && (
      <NeedsYou overview={overview} className={cn("max-md:px-4", className)} />
    )
  if (!next && !last)
    return (
      <>
        <ForMe help={help} className="mt-6 md:mt-0" />
        {/* No poster stands above it here, so it begins where the title of a page does. */}
        {needs("pt-6 md:pt-2")}
        <NoShows hasFreeTime={hasFreeTime} />
      </>
    )
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 md:gap-12">
      <div>
        {next ? <NextShow show={next} /> : <LastShow show={last} />}
        <HomeBackstage
          about={backstage}
          shows={shows}
          posterOf={(next ?? last).id}
          className="mt-4 max-md:px-4"
        />
      </div>
      <ForMe help={help} />
      {needs()}
      {!next && <BetweenShows last={last} hasFreeTime={hasFreeTime} />}
    </div>
  )
}

/** Nobody has been in a show here yet, but admins pick people by what they fill in now. */
function NoShows({ hasFreeTime }: { hasFreeTime: boolean }) {
  const t = useTexts()
  const words = t.home.noShows
  const { isClubAdmin } = useSession()
  return (
    <EmptyState
      kind="waiting"
      title={isClubAdmin ? words.title : words.notInOne}
      description={isClubAdmin ? words.why : words.notInOneWhy}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {isClubAdmin && (
            <Button
              nativeButton={false}
              render={<Link to="/app/shows?new=1" />}
            >
              {t.common.newShow}
            </Button>
          )}
          <SayMine hasFreeTime={hasFreeTime} />
        </div>
      }
    />
  )
}

function HomeContent({
  data: { shows, hasUpcomingAvailability, freeTimeHelp, backstage },
  allShows,
  overview,
  freeTime,
}: {
  data: HomeDto
  /** Also one that was over yesterday: its pictures are still new. */
  allShows: SpaceSummaryDto[]
  overview: ClubOverviewDto | undefined
  /** The reader's own. null: not known. */
  freeTime: Interval[] | null
}) {
  const now = useNow()
  const { timeZone } = useFormat()
  const rehearsals = shows
    .flatMap((show) => show.nextRehearsals)
    .filter((r) => Date.parse(r.endsAt) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  // Until the day is over: on the evening itself people need its stage view.
  const [nextShow] = sortShows(
    shows.map(({ space }) => space),
    now,
    timeZone
  ).upcoming
  const first = rehearsals[0]
  const next =
    first && (!nextShow || first.startsAt < nextShow.eventAt)
      ? first
      : undefined
  const home = next && shows.find(({ space }) => space.id === next.spaceId)
  // The poster and "Your show needs" are never about the same rehearsal.
  const running = overview?.shows
    .flatMap((show) => show.rehearsals)
    .find((r) => r.id === next?.id && isOn(r, now))

  const gear = useGearToBring(shows)
  const { memberId } = useSession()
  const polls = pollsOnHome(shows, memberId)
  const later = next ? rehearsals.slice(1) : rehearsals
  // Only of what was there at first: an answer must not move the row it was given in.
  const [asksFirst] = useState(() => asksSomething(shows, later, memberId))
  const isOneColumn = !useMediaQuery("(min-width: 64rem)")
  const comingUp = (
    <ComingUp
      shows={shows}
      rehearsals={later}
      hasNext={next !== undefined}
      hasFreeTime={hasUpcomingAvailability}
    />
  )
  const isFirst = isOneColumn && asksFirst

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 md:gap-12">
      <div>
        {home ? (
          <NextRehearsal home={home} rehearsal={next} running={running} />
        ) : (
          nextShow && <NextShow show={nextShow} overview={overview} />
        )}
        <GearSoon gear={gear} posterOf={next ? next.spaceId : nextShow?.id} />
        <HomeBackstage
          about={backstage}
          shows={allShows}
          posterOf={home ? home.space.id : nextShow?.id}
          className="mt-4 max-md:px-4"
        />
        <ForMe help={freeTimeHelp} className="mt-8">
          <ChooseTimes polls={polls} freeTime={freeTime} />
          <GearQuestions gear={gear} />
        </ForMe>
        {overview && (
          <NeedsYou
            overview={overview}
            onPoster={running && next?.spaceId}
            settledAbove={polls
              .filter(({ poll }) => readyTimes(poll).length > 0)
              .map(({ poll }) => poll.id)}
            // Without the poster it opens the page.
            className="pt-8 max-md:px-4 md:pt-10"
          />
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 max-md:px-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {isFirst && comingUp}
        <MySongs shows={shows} rehearsal={next} />
        <div className="grid content-start gap-10">
          {!isFirst && comingUp}
          <GearLater gear={gear} />
          <YourShows shows={shows} />
        </div>
      </div>
    </div>
  )
}
