import { useState } from "react"

import { useGetClubOverviewQuery } from "@/app/api/endpoints/club"
import { useListJoinRequestsQuery } from "@/app/api/endpoints/join-requests"
import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import {
  useGetWorkspaceQuery,
  useListMembersQuery,
} from "@/app/api/endpoints/workspace"
import { ClosedTab } from "@/app/session/require-club-admin"
import { useSession } from "@/app/session/use-session"
import { SEARCH_FROM } from "@/components/shared/search-field"
import { QueryState } from "@/components/states/query-state"
import { RegionError } from "@/components/states/region-error"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useHashTarget } from "@/hooks/use-hash-target"
import { useShortWait } from "@/hooks/use-short-wait"
import { useViewParams } from "@/hooks/use-view-params"
import { adminsToAsk, workingLink } from "@/lib/invites"
import { AddByEmail } from "@/pages/club/people/add-by-email"
import { ClubMembers } from "@/pages/club/people/club-members"
import { InvitePoster } from "@/pages/club/people/invite-poster"
import { JoinRequests } from "@/pages/club/people/join-requests"
import { PostSheet } from "@/pages/club/people/post-sheet"
import { useTexts } from "@/texts"

/** Who is in the club, and for people who may invite, how new people get in. */
export default function ClubPeoplePage() {
  const { shared, problems } = useTexts()
  const { seesMembers } = useSession()
  if (seesMembers) return <ClubPeople />
  return (
    <ClosedTab
      title={shared.state.forbidden}
      description={problems["club/only-admins-see-members"]}
    />
  )
}

function ClubPeople() {
  const { people: t } = useTexts("club")
  const { workspaceId, isClubAdmin, canInvite } = useSession()
  const wid = workspaceId ?? ""
  const club = useGetWorkspaceQuery(wid, { skip: !wid || !canInvite })
  const people = useListMembersQuery(wid, { skip: !wid })
  const shows = useListSpacesQuery(wid, { skip: !wid })
  const requests = useListJoinRequestsQuery(wid, {
    skip: !wid || !isClubAdmin,
  })
  // Gone with the role, and never those of the club before: `data` would keep both.
  const waiting = isClubAdmin ? requests.currentData : undefined
  // On a phone whoever waits comes before the way in. Decided once, so that the page keeps its order while they are answered.
  const [waitedAtFirst, setWaitedAtFirst] = useState<boolean | null>(null)
  if (waitedAtFirst === null && waiting) setWaitedAtFirst(waiting.length > 0)
  const [posting, setPosting] = useState(false)
  // The charts link here with this filter. A lot to count, so nobody else pays for it.
  const askedNoSong = useViewParams().view.only === "no-song"
  const overview = useGetClubOverviewQuery(wid, { skip: !wid || !askedNoSong })
  const hasMembers =
    people.data !== undefined &&
    shows.data !== undefined &&
    (!askedNoSong || overview.data !== undefined)
  // The parts of this page come in an order that follows from all of them, so they appear together.
  const { waits, gaveUp } = useShortWait(
    [club, people, shows, requests, overview].some((part) => part.isLoading)
  )
  const showsPlace = useDelayedPending(waits)
  useHashTarget(
    !showsPlace &&
      hasMembers &&
      (!canInvite || club.data !== undefined) &&
      (!isClubAdmin || !requests.isLoading)
  )
  if (!workspaceId) return null
  const skeleton = <Skeleton className="h-96" />
  if (showsPlace) return skeleton
  if (waits) return null

  const members = (
    <section id="members" tabIndex={-1} className="outline-none">
      {!hasMembers && (
        <h2 className="mb-3 font-poster text-section">{t.title}</h2>
      )}
      <QueryState
        isLoading={people.isLoading || shows.isLoading || overview.isLoading}
        isError={people.isError || shows.isError || overview.isError}
        hasData={hasMembers}
        what={t.what}
        onRetry={() => {
          void people.refetch()
          void shows.refetch()
          if (askedNoSong) void overview.refetch()
        }}
        skeleton={skeleton}
        hasWaited={gaveUp}
      >
        {people.data && shows.data && (
          <ClubMembers
            wid={wid}
            everyone={people.data}
            noSong={overview.data?.noSong ?? []}
            shows={shows.data}
            linkWorks={workingLink(club.data?.invite) !== null}
          />
        )}
      </QueryState>
    </section>
  )
  const linkForMe =
    isClubAdmin || !club.data || workingLink(club.data.invite) !== null
  if (!canInvite)
    return (
      <div className="max-w-3xl">
        {members}
        <WhoCanInvite className="mt-8" />
      </div>
    )

  const invite = (
    <div
      key="invite"
      id="invite"
      tabIndex={-1}
      className="outline-none lg:col-start-2"
    >
      {linkForMe ? (
        <QueryState
          isLoading={club.isLoading}
          isError={club.isError}
          hasData={club.data !== undefined}
          what={t.whatInvite}
          onRetry={() => void club.refetch()}
          skeleton={<Skeleton className="h-76 rounded-cover" />}
          hasWaited={gaveUp}
        >
          {club.data && (
            <InvitePoster
              wid={wid}
              clubName={club.data.name}
              invite={club.data.invite}
              canChange={isClubAdmin}
              onPost={isClubAdmin ? () => setPosting(true) : undefined}
            />
          )}
        </QueryState>
      ) : (
        <WhoCanInvite />
      )}
    </div>
  )
  const list = (
    <div
      key="list"
      className="grid grid-cols-[minmax(0,1fr)] content-start gap-10 lg:col-start-1 lg:row-span-2 lg:row-start-1"
    >
      {isClubAdmin && requests.isError && !waiting && (
        <RegionError
          what={t.requests.what}
          onRetry={() => void requests.refetch()}
        />
      )}
      {waiting && club.data && people.data && shows.data && (
        <JoinRequests
          wid={wid}
          clubName={club.data.name}
          requests={waiting}
          ask={club.data.ask}
          members={people.data}
          shows={shows.data}
          onPost={() => setPosting(true)}
        />
      )}
      {members}
    </div>
  )
  // On a phone a small club starts with the way in, a grown one with its people. A laptop has room for both.
  const small =
    people.data && people.data.length < SEARCH_FROM && !waitedAtFirst
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      {small ? [invite, list] : [list, invite]}
      <AddByEmail wid={wid} />
      {isClubAdmin && club.data && (
        <PostSheet
          wid={wid}
          clubName={club.data.name}
          ask={club.data.ask}
          open={posting}
          onOpenChange={setPosting}
          fallbackFocus={() => document.querySelector("#invite h2")}
        />
      )}
    </div>
  )
}

/** Without a link to share: who has it. */
function WhoCanInvite({ className }: { className?: string }) {
  const { invite: t } = useTexts("club").people
  const { workspaceId, memberId, canInvite } = useSession()
  const { data: people = [] } = useListMembersQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const admins = adminsToAsk(people, memberId)
  if (admins.length === 0) return null
  return (
    <div className={className}>
      <p className="max-w-prose rounded-xl bg-muted p-4 text-pretty">
        {canInvite ? t.askToTurnOn({ admins }) : t.askForLink({ admins })}
      </p>
    </div>
  )
}
