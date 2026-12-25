import { ListChecks, X } from "lucide-react"
import { useRef, useState } from "react"

import { useSession } from "@/app/session/use-session"
import { FoldButton } from "@/components/charts/fold-button"
import { SEARCH_FROM, SearchField } from "@/components/shared/search-field"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type {
  ListedMemberDto,
  PersonRefDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useViewParams, useViewText } from "@/hooks/use-view-params"
import { AddToShowDialog } from "@/pages/club/people/add-to-show-dialog"
import {
  belongsTo,
  isWho,
  matches,
  WHO,
  whoWords,
  type Who,
} from "@/pages/club/people/find-members"
import { MemberRow } from "@/pages/club/people/member-row"
import { TakeBackInvitations } from "@/pages/club/people/take-back-invitations"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { sortShows } from "@/pages/shows/sort-shows"
import { useTexts } from "@/texts"

/** A long club shows its first people; the rest are one tap or a search away, so the page below stays in reach. */
const FOLD_FROM = 12
const FOLDED = 8
/** Fewer people need no filters. */
const FILTER_FROM = 5

/** Everyone in the club: find somebody, narrow the list down, add one or several people to a show. */
export function ClubMembers({
  wid,
  everyone,
  noSong,
  shows,
  linkWorks,
}: {
  wid: string
  everyone: ListedMemberDto[]
  noSong: PersonRefDto[]
  /** Those that the reader can open. */
  shows: SpaceSummaryDto[]
  linkWorks: boolean
}) {
  const texts = useTexts("club")
  const { list: t, person } = texts.people
  const { memberId: meId, isClubAdmin } = useSession()
  const { upcoming } = sortShows(shows, useNow(), useFormat().timeZone)
  const runs = upcoming.filter((show) => show.canManage)
  /** Without a show ahead, a club admin can still create one. */
  const canAdd = runs.length > 0 || isClubAdmin
  const reader = { meId, isClubAdmin, runs, noSong }
  const inFilter = (filter: Who) =>
    everyone.filter((m) => belongsTo(filter, m, reader))

  const { view, setView } = useViewParams()
  const {
    text: search,
    setText: setSearch,
    save: saveSearch,
  } = useViewText("find")
  const who = isWho(view.only) ? view.only : null
  const listed = who ? inFilter(who) : everyone
  const [showAll, setShowAll] = useState(false)
  /** null: not picking people. A link can ask for everybody in a filter. */
  const [picked, setPicked] = useState<string[] | null>(() =>
    view.pick === "all" && canAdd ? listed.map((m) => m.id) : null
  )
  const [adding, setAdding] = useState<ListedMemberDto[] | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const pickButton = useRef<HTMLButtonElement>(null)

  const searching = search.trim() !== ""
  const found = searching
    ? listed.filter((m) => matches(m, search).found)
    : listed
  const members = found.filter((m) => m.status === "active")
  const invited = found.filter((m) => m.status === "invited")
  const joined = everyone.filter((m) => m.status === "active").length
  const chips = WHO.map((value) => ({
    value,
    chip: whoWords(texts, value, reader).chip,
    count: inFilter(value).length,
  })).filter(
    ({ value, count }) =>
      value === who || (count > 0 && everyone.length >= FILTER_FROM)
  )
  const picking = picked !== null
  const chosen = picked ? everyone.filter((m) => picked.includes(m.id)) : []
  const unanswered = chosen.filter((m) => m.status === "invited")
  useFocusAfterRemoval(found.length, heading)
  const foldable = !picking && !who && !searching && members.length >= FOLD_FROM

  const toggle = (id: string) =>
    setPicked((now) =>
      !now ? now : now.includes(id) ? now.filter((x) => x !== id) : [...now, id]
    )
  const allPicked =
    picking && found.length > 0 && found.every((m) => picked.includes(m.id))
  const pickAll = () => {
    const ids = found.map((m) => m.id)
    setPicked((now) =>
      allPicked
        ? (now ?? []).filter((id) => !ids.includes(id))
        : [...new Set([...(now ?? []), ...ids])]
    )
  }
  const stopPicking = () => {
    setPicked(null)
    setView({ pick: null })
  }

  const noteOn = (member: ListedMemberDto) => {
    const { invitedById, invitedByName } = member
    const names = upcoming
      .filter((show) => member.showIds.includes(show.id))
      .map((show) => show.name)
    return person.note({
      invitedBy: invitedById === meId ? null : invitedByName,
      shows: names,
      // A coordinator sees only some of the shows. And one filter says it already.
      noShow:
        names.length === 0 &&
        isClubAdmin &&
        upcoming.length > 0 &&
        member.status === "active" &&
        who !== "no-show",
    })
  }
  const inAllOfMine = (member: ListedMemberDto) =>
    runs.length > 0 && runs.every((show) => member.showIds.includes(show.id))

  const rows = (people: ListedMemberDto[]) => (
    <ul className="divide-y divide-border/60">
      {people.map((member) => (
        <MemberRow
          key={member.id}
          wid={wid}
          member={member}
          isMe={member.id === meId}
          canManage={isClubAdmin}
          linkWorks={linkWorks}
          note={
            searching && matches(member, search).byEmail
              ? member.email
              : noteOn(member)
          }
          invitations={everyone
            .filter(
              (m) => m.status === "invited" && m.invitedById === member.id
            )
            .map((m) => m.id)}
          onAddToShow={
            !canAdd || inAllOfMine(member)
              ? undefined
              : () => setAdding([member])
          }
          pick={
            picked
              ? {
                  checked: picked.includes(member.id),
                  onToggle: () => toggle(member.id),
                }
              : undefined
          }
        />
      ))}
    </ul>
  )

  return (
    <>
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
        <h2
          ref={heading}
          tabIndex={-1}
          className="min-w-0 flex-1 basis-32 font-poster text-section outline-none"
        >
          {t.title({
            shown: members.length,
            joined,
            // "Pick all" counts them too.
            invited: invited.length,
          })}
        </h2>
        {canAdd && everyone.length > 1 && (
          // One button, so that the keyboard stays on it when picking starts.
          <Button
            ref={pickButton}
            variant="outline"
            size="sm"
            disabled={picking && found.length === 0}
            onClick={() => (picking ? pickAll() : setPicked([]))}
          >
            <ListChecks data-icon="inline-start" aria-hidden="true" />
            {!picking
              ? t.pickSeveral
              : allPicked
                ? t.pickNobody
                : t.pickAll(found.length)}
          </Button>
        )}
      </div>
      <div className="mt-3">
        {everyone.length >= SEARCH_FROM && (
          <SearchField
            label={isClubAdmin ? t.searchEmails : t.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onBlur={saveSearch}
          />
        )}
        {chips.length > 0 && (
          <ToggleGroup
            aria-label={t.showOnly}
            variant="outline"
            size="sm"
            className="mt-3 max-w-full flex-wrap first:mt-0"
            value={who ? [who] : []}
            onValueChange={([value]) =>
              setView({ only: value ?? null, pick: null })
            }
          >
            {chips.map(({ value, chip, count }) => (
              <ToggleGroupItem
                key={value}
                value={value}
                aria-label={`${chip}, ${texts.units.people(count)}`}
                className="h-auto min-h-8 max-w-full gap-1.5 py-1"
              >
                {/* Two lines with very large text, or a long name of a show. */}
                <span className="line-clamp-2 min-w-0 text-start wrap-anywhere whitespace-normal">
                  {chip}
                </span>
                <span className="text-muted-foreground">{count}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {picked && (
          <div className="sticky top-13 z-10 -mx-4 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 border-b bg-background px-4 py-2 md:-mx-2 md:px-2">
            <Button
              variant="ghost"
              size="icon"
              className="-ms-2"
              aria-label={t.stopPicking}
              onClick={() => {
                stopPicking()
                pickButton.current?.focus()
              }}
            >
              <X aria-hidden="true" />
            </Button>
            <p role="status" className="mr-auto font-semibold">
              {t.picked(picked.length)}
            </p>
            <Button
              size="sm"
              disabled={picked.length === 0}
              onClick={() => setAdding(chosen)}
            >
              {t.addToShow}
            </Button>
            {isClubAdmin && unanswered.length > 0 && (
              <TakeBackInvitations
                wid={wid}
                memberIds={unanswered.map((m) => m.id)}
                onDone={stopPicking}
                finalFocus={() => heading.current}
              />
            )}
          </div>
        )}
        <LiveRegion message={searching || who ? t.found(found.length) : ""} />
        <div className="mt-2">
          {found.length === 0 && (
            <div className="grid justify-items-start gap-3 py-4">
              <p className="text-pretty text-muted-foreground">
                {who && listed.length === 0
                  ? whoWords(texts, who, reader).nobody
                  : who
                    ? t.noMatchHere({ search: search.trim() })
                    : t.noMatch({ search: search.trim() })}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("")
                  setView({ find: null, only: null, pick: null })
                  heading.current?.focus({ preventScroll: true })
                }}
              >
                {texts.common.showEverybody}
              </Button>
            </div>
          )}
          {rows(foldable && !showAll ? members.slice(0, FOLDED) : members)}
          {foldable && (
            <FoldButton
              open={showAll}
              all={t.showAll(members.length)}
              onChange={setShowAll}
            />
          )}
          {invited.length > 0 && (
            <div className={members.length > 0 ? "mt-8" : "mt-2"}>
              <h3 className="font-semibold">{t.invited}</h3>
              <p className="text-sm text-pretty text-muted-foreground">
                {isClubAdmin ? t.invitedText : t.invitedTextNoEmails}
              </p>
              {rows(invited)}
            </div>
          )}
        </div>
      </div>
      {adding && (
        <AddToShowDialog
          people={adding}
          shows={runs}
          onClose={() => setAdding(null)}
          onAdded={() => {
            if (!picking) return
            stopPicking()
            // Those who were added may leave the list, and a phone would end up somewhere under it.
            heading.current?.scrollIntoView()
          }}
          fallbackFocus={() => heading.current}
        />
      )}
    </>
  )
}
