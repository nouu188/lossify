import { Plus } from "lucide-react"
import { lazy, Suspense, useId, useMemo, useRef, useState } from "react"

import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { CopyButton } from "@/components/shared/copy-button"
import { SEARCH_FROM } from "@/components/shared/search-field"
import { EmptyState } from "@/components/states/empty-state"
import { LiveRegion } from "@/components/states/live-region"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { SpaceMemberDto } from "@/contracts/api"
import { isFinalized, needsPeople } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useOpenRow } from "@/hooks/use-open-row"
import { useShortWait } from "@/hooks/use-short-wait"
import { useShowOver } from "@/hooks/use-show-over"
import { useViewParams, useViewText } from "@/hooks/use-view-params"
import { adminsBut } from "@/lib/names"
import { OpenChips } from "@/pages/show/people/open-chips"
import { OpenAction, OpenLine } from "@/pages/show/people/open-line"
import type { PeopleContext } from "@/pages/show/people/people-context"
import {
  findPeople,
  inLineup,
  playedParts,
  songsByPerson,
} from "@/pages/show/people/people-model"
import {
  nextToAnswer,
  OPEN_THINGS,
  openAbout,
  type OpenThing,
} from "@/pages/show/people/people-open"
import { PeopleSearch } from "@/pages/show/people/people-search"
import { PersonRow } from "@/pages/show/people/person-row"
import { PersonSheets } from "@/pages/show/people/person-sheets"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useSteadyOrder } from "@/pages/show/people/use-steady-order"
import { useFreeTime } from "@/pages/show/rehearsals/use-schedule-data"
import { useTexts } from "@/texts"

const AddPeopleDialog = lazy(
  () => import("@/pages/show/people/add-people-dialog")
)

/** Who is in this show, how they are doing, and who still has to be asked for something. */
export default function PeoplePage() {
  const t = useTexts("show")
  const { spaceId, space, canManage } = useSpaceRoute()
  const { workspaceId, memberId, seesMembers, parts: clubParts } = useSession()
  const format = useFormat()
  const now = useNow()
  const query = useListSpaceMembersQuery(spaceId, { skip: !spaceId })
  const songs = useListSongsQuery(spaceId, { skip: !spaceId })
  const isOver = useShowOver(space)
  /** Who still has to be asked for something: nobody once the show is over. */
  const asks = canManage && !isOver
  /** New people come from the club's member list. */
  const canAdd = canManage && seesMembers
  const booked = useListRehearsalsQuery(spaceId, { skip: !spaceId || !asks })
  const freeTime = useFreeTime(space, now, asks)
  const { view, setView } = useViewParams()
  const search = useViewText("find")
  const order = useAppSelector((state) => state.uiPreferences.peopleOrder)
  const [adding, setAdding] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const lineId = useId()

  const people = useMemo(() => query.data ?? [], [query.data])
  const songsOf = useMemo(
    () =>
      songs.data && space ? songsByPerson(songs.data, space.lineup) : null,
    [songs.data, space]
  )
  const played = useMemo(
    () => playedParts(people, clubParts),
    [people, clubParts]
  )
  const slotsByMember = freeTime.slotsByMember
  const toAnswer = useMemo(
    () => nextToAnswer(booked.data ?? [], now),
    [booked.data, now]
  )
  const { timeZone } = format
  const open = useMemo(
    () =>
      new Map(
        people.map((p) => [
          p.memberId,
          asks
            ? openAbout(p, { songsOf, toAnswer, slotsByMember }, now, timeZone)
            : [],
        ])
      ),
    [people, asks, songsOf, toAnswer, slotsByMember, now, timeZone]
  )
  const isOpen = (p: SpaceMemberDto, thing: OpenThing) =>
    open.get(p.memberId)?.includes(thing) ?? false
  const count = (thing: OpenThing) =>
    people.filter((p) => isOpen(p, thing)).length
  const only =
    (asks && OPEN_THINGS.find((thing) => thing === view.only)) || null

  const canSearch = people.length >= SEARCH_FROM
  const text = canSearch ? search.text.trim() : ""
  const row = useOpenRow(
    "person",
    query.isSuccess && !query.isFetching
      ? people.map((p) => p.memberId)
      : undefined
  )
  const ordered = useSteadyOrder(
    people,
    canSearch ? order : "name",
    songsOf && ((id) => inLineup(songsOf.get(id) ?? []).length)
  )
  const found = text ? findPeople(ordered, text) : ordered
  const matching = only ? found.filter((p) => isOpen(p, only)) : found
  // Whoever is open stays when they are done: nobody should lose the row they are working in.
  const shown = only
    ? found.filter((p) => isOpen(p, only) || p.memberId === row.open)
    : found
  useFocusAfterRemoval(shown.length, heading)

  // The chips above the list would push it down, and a link to one of them needs to know whom it means.
  const { waits } = useShortWait(
    query.isSuccess &&
      asks &&
      (isNew(songs) || isNew(booked) || isNew(freeTime))
  )
  const showEverybody = () => {
    search.setText("")
    setView({ find: null, only: null })
  }

  if (!space) return null
  const context: PeopleContext = {
    space,
    meId: memberId,
    people,
    freeTime,
    now,
    isOver,
  }
  const others = matching.filter((p) => p.memberId !== memberId)
  const canCast = songs.data?.some(
    (s) => isFinalized(space.lineup, s.id) && needsPeople(s.parts)
  )

  return (
    <PersonSheets space={space} members={people} heading={heading}>
      <div className="space-y-4 md:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2
              ref={heading}
              tabIndex={-1}
              className="font-poster text-section outline-none"
            >
              {people.length > 0
                ? t.units.people(people.length)
                : t.common.pages.people}
            </h2>
            {/* Members cannot change anything here, so tell them who can. */}
            {!canManage && people.length > 0 && (
              <p className="mt-1 max-w-prose text-pretty text-muted-foreground">
                {t.people.hint({
                  ask: isOver ? null : adminsBut(memberId, people),
                })}
              </p>
            )}
          </div>
          {canAdd && people.length > 0 && (
            <Button
              variant={isOver ? "outline" : "default"}
              onClick={() => setAdding(true)}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {t.common.addPeople}
            </Button>
          )}
        </div>

        <QueryState
          isLoading={query.isLoading || waits}
          isError={query.isError}
          hasData={query.data !== undefined && !waits}
          what={t.people.what}
          onRetry={() => void query.refetch()}
          skeleton={<PeopleSkeleton />}
        >
          {canSearch && (
            <PeopleSearch search={search} order={order} parts={played} />
          )}
          {asks && (
            <OpenChips
              counts={{
                answer: count("answer"),
                songs: count("songs"),
                free: count("free"),
                parts: count("parts"),
              }}
              toAnswer={toAnswer}
              now={now}
              picked={only}
              // The open row may be somebody the next view is not about.
              onPick={(thing) => setView({ only: thing, person: null })}
            />
          )}
          {/* Without anything to do, the chip has said it all. */}
          {only && others.length > 0 && (only !== "songs" || canCast) && (
            <OpenLine
              id={lineId}
              text={t.people.open[only](matching.length)}
              several={only === "free"}
            >
              <OpenAction
                thing={only}
                people={others}
                space={space}
                toAnswer={toAnswer}
                heading={heading}
                describedBy={lineId}
              />
            </OpenLine>
          )}
          {only && count(only) === 0 && (
            <OpenLine text={t.people.done[only]}>
              <Button variant="outline" size="sm" onClick={showEverybody}>
                {t.common.showEverybody}
              </Button>
            </OpenLine>
          )}

          {people.length === 0 ? (
            <EmptyState
              kind="first-run"
              title={t.needs.crew.nobody}
              description={canAdd ? t.people.emptyHowTo : t.people.emptyWhy}
              action={
                canAdd && (
                  <Button onClick={() => setAdding(true)}>
                    {t.common.addPeople}
                  </Button>
                )
              }
            />
          ) : shown.length > 0 ? (
            <ul className="divide-y divide-border/60">
              {shown.map((person) => (
                <PersonRow
                  key={person.memberId}
                  person={person}
                  songs={songsOf && (songsOf.get(person.memberId) ?? [])}
                  context={context}
                  open={person.memberId === row.open}
                  onToggle={(button) => row.toggle(person.memberId, button)}
                />
              ))}
            </ul>
          ) : (
            // When nothing is open anymore, the line above has said so.
            (!only || count(only) > 0) && (
              <div className="grid justify-items-start gap-3 py-4">
                <p>{t.people.noMatch({ text, only })}</p>
                <Button variant="outline" size="sm" onClick={showEverybody}>
                  {t.common.showEverybody}
                </Button>
              </div>
            )
          )}
          {canManage && matching.length > 1 && (
            <CopyButton
              label={t.people.copyNames}
              variant="ghost"
              className="-mx-3"
              text={matching.map((p) => p.name).join("\n")}
            />
          )}
        </QueryState>
        <LiveRegion
          message={
            text || only
              ? t.people.shown({ shown: shown.length, people: people.length })
              : ""
          }
        />
      </div>

      {adding && workspaceId && (
        <Suspense>
          <AddPeopleDialog
            onClose={() => setAdding(false)}
            wid={workspaceId}
            space={space}
            current={people}
            songs={
              songs.data?.filter((song) =>
                isFinalized(space.lineup, song.id)
              ) ?? []
            }
          />
        </Suspense>
      )}
    </PersonSheets>
  )
}

/**
 * Loading for the first time. The details of a person ask once more for what was refused: hiding them meanwhile would
 * open them anew, and they would ask again without end.
 */
const isNew = (query: { isLoading: boolean; error?: unknown }) =>
  query.isLoading && query.error === undefined

function PeopleSkeleton() {
  return (
    <div className="grid gap-3">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-13" />
      ))}
    </div>
  )
}
