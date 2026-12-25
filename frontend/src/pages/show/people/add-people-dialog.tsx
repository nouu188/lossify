import { useEffect, useMemo, useRef, useState } from "react"

import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { PendingButton } from "@/components/shared/pending-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { SearchField } from "@/components/shared/search-field"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import type {
  MemberDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { canPlayPart, isFinalized } from "@/contracts/logic"
import { discardDraft, readDraft, writeDraft } from "@/hooks/use-draft"
import { useFormat } from "@/hooks/use-format"
import { useLeave } from "@/hooks/use-leave"
import { notify } from "@/lib/notify"
import { isBecause, problemMessage } from "@/lib/problem"
import { AddedPeople } from "@/pages/show/people/added-people"
import {
  groupAddCandidates,
  latestOthers,
  missingParts,
} from "@/pages/show/people/add-people-order"
import { InviteNewcomer } from "@/pages/show/people/invite-newcomer"
import { findPeople } from "@/pages/show/people/people-model"
import { PickedPeople } from "@/pages/show/people/picked-people"
import { recentRemovals, returnText } from "@/pages/show/people/recent-removals"
import { SamePeople } from "@/pages/show/people/same-people"
import { useAddPeople } from "@/pages/show/people/use-add-people"
import { useRemoval } from "@/pages/show/people/use-removal"
import { useTexts } from "@/texts"

/**
 * Pick club members who are not in this show yet. The ticks stay for this visit until they are added or cleared.
 * Whoever was taken out a moment ago stands on top and comes back with their songs and answers.
 */
export default function AddPeopleDialog({
  onClose,
  wid,
  space,
  current,
  songs,
}: {
  onClose: () => void
  wid: string
  space: SpaceDto
  current: SpaceMemberDto[]
  songs: SongDto[]
}) {
  const t = useTexts("show")
  const words = t.people.add
  const members = useListMembersQuery(wid)
  const { data: shows = [] } = useListSpacesQuery(wid)
  const format = useFormat()
  const { add, takeBack, offerUndo, isAdding } = useAddPeople(space)
  const { bringBack, isRestoring } = useRemoval(space)
  const [removals] = useState(() => recentRemovals(space.id))
  const removalOf = (id: string) => removals.find((r) => r.memberId === id)
  const [search, setSearch] = useState("")
  const [failure, setFailure] = useState<unknown>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const [added, setAdded] = useState<SpaceMemberDto[]>([])
  const doneButton = useRef<HTMLButtonElement>(null)

  const draftKey = `add-people-${space.id}`
  const [ticks, setTicks] = useState<string[]>(() => readDraft(draftKey) ?? [])
  useEffect(() => {
    if (ticks.length === 0) discardDraft(draftKey)
    else writeDraft(draftKey, ticks)
  }, [draftKey, ticks])

  const candidates = useMemo(() => {
    const inShow = new Set(current.map((p) => p.memberId))
    return new Map(
      members.data?.filter((m) => !inShow.has(m.id)).map((m) => [m.id, m])
    )
  }, [members.data, current])
  // Somebody may have been added or have left the club since they were ticked.
  const picked = useMemo(
    () => ticks.flatMap((id) => candidates.get(id) ?? []),
    [ticks, candidates]
  )
  const pickedIds = picked.map((m) => m.id)

  // An idea needs nobody yet.
  const missing = useMemo(
    () => missingParts(songs.filter((s) => isFinalized(space.lineup, s.id))),
    [songs, space.lineup]
  )
  const found = findPeople([...candidates.values()], search)
  const removed = found.filter((m) => removalOf(m.id))
  const { newcomers, needed, others, invited } = groupAddCandidates(
    found.filter((m) => !removalOf(m.id)),
    missing,
    (m) => m.joinedAt !== null && format.daysUntil(m.joinedAt) === 0
  )
  const shown = [...removed, ...newcomers, ...needed, ...others, ...invited]
  const canFill = (part: string) => (m: MemberDto) =>
    m.status === "active" && canPlayPart(m.capabilities, part)
  const fillable = missing.filter((part) => needed.some(canFill(part)))
  const nobodyPlays = missing.filter(
    (part) => ![...candidates.values()].some(canFill(part))
  )

  const typed = search.trim()
  const everyoneIn = members.data !== undefined && candidates.size === 0
  const allPicked =
    shown.length > 0 && shown.every((m) => pickedIds.includes(m.id))
  const inShowAlready =
    typed === "" ? [] : findPeople(current, typed).map((p) => p.name)
  const otherShows = latestOthers(shows, space.id)

  const pick = (ids: string[]) =>
    setTicks((before) => [
      ...ids.filter((id) => !before.includes(id)),
      ...before,
    ])
  const unpick = (ids: string[]) =>
    setTicks((before) => before.filter((id) => !ids.includes(id)))
  const toggle = (id: string) =>
    pickedIds.includes(id) ? unpick([id]) : pick([id])

  const undoLater = (people: SpaceMemberDto[]) =>
    offerUndo(people, () =>
      writeDraft(
        draftKey,
        people.map((p) => p.memberId)
      )
    )
  const isHere = useLeave(() => undoLater(added))
  useEffect(() => {
    if (added.length > 0) doneButton.current?.focus()
  }, [added])

  /** Undoes the removal of everybody ticked who was just taken out. The others, and whoever it is too late for, are left. */
  const putBack = async () => {
    const left: MemberDto[] = []
    for (const person of picked) {
      const removal = removalOf(person.id)
      if (removal)
        try {
          await bringBack(
            { memberId: person.id, name: person.name },
            removal.undoId
          )
          continue
        } catch (error) {
          if (!isBecause(error, "too-late-to-undo")) throw error
        }
      left.push(person)
    }
    return left
  }

  const save = async () => {
    setFailure(null)
    try {
      const left = await putBack()
      const people = left.length > 0 ? await add(left.map((m) => m.id)) : []
      const without = left.filter((m) => (removalOf(m.id)?.songs ?? 0) > 0)
      if (without.length > 0)
        notify.success(
          words.withoutSongs(without.map((m) => m.name)),
          words.withoutSongsWhy
        )
      discardDraft(draftKey)
      if (!isHere.current) return undoLater(people)
      setTicks([])
      setSearch("")
      setAdded(people)
      // Everybody is back, or somebody else was faster with all of them.
      if (people.length === 0) onClose()
    } catch (error) {
      if (!notify.refused(error, t.common.nobodyAdded)) setFailure(error)
    }
  }
  const undo = () => {
    setAdded([])
    pick(added.map((p) => p.memberId))
    void takeBack(added)
  }

  const detailOf = (m: MemberDto) => {
    const removal = removalOf(m.id)
    if (removal) return returnText(t, removal, songs)
    if (m.status === "invited") return words.invited
    return m.capabilities.join(", ") || t.people.row.noParts
  }
  const list = (title: string, people: MemberDto[]) =>
    people.length > 0 && (
      <section>
        <h3 className="mt-4 mb-1 text-sm font-semibold">{title}</h3>
        <ul>
          {people.map((m) => (
            <li key={m.id}>
              <label className="-mx-2 flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted has-data-checked:bg-secondary">
                <MemberAvatar name={m.name} avatarUrl={m.avatarUrl} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold wrap-break-word">
                    {m.name}
                  </span>
                  <span className="block text-sm wrap-break-word text-muted-foreground">
                    {detailOf(m)}
                  </span>
                </span>
                <Checkbox
                  checked={pickedIds.includes(m.id)}
                  onCheckedChange={() => toggle(m.id)}
                  className="size-5"
                />
              </label>
            </li>
          ))}
        </ul>
      </section>
    )

  const inviteNewcomer = (
    <InviteNewcomer
      wid={wid}
      showName={space.name}
      typed={shown.length === 0 ? typed : ""}
      onAdded={(member) => {
        setSearch("")
        pick([member.id])
        // The form is gone, and this is what comes next.
        addButton.current?.focus()
      }}
    />
  )

  if (added.length > 0)
    return (
      <ResponsiveDialog
        open
        onOpenChange={(open) => !open && onClose()}
        step="added"
        title={words.done({
          names: added.map((p) => p.name),
          show: space.name,
        })}
        description={words.sayHello}
        footer={
          <div className="dialog-buttons w-full">
            <Button variant="outline" onClick={undo}>
              {t.common.undo}
            </Button>
            <Button ref={doneButton} onClick={onClose}>
              {t.common.done}
            </Button>
          </div>
        }
      >
        <AddedPeople people={added} space={space} />
      </ResponsiveDialog>
    )

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      step="pick"
      isSearching={search !== ""}
      title={t.common.addPeople}
      description={words.howTo({ show: space.name })}
      footer={
        <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-3">
          {!everyoneIn && (
            <PickedPeople
              people={picked}
              onRemove={(id) => unpick([id])}
              onClear={() => setTicks([])}
            />
          )}
          <div className="dialog-buttons">
            <Button type="button" variant="outline" onClick={onClose}>
              {t.common.close}
            </Button>
            {!everyoneIn && (
              <PendingButton
                ref={addButton}
                pending={isAdding || isRestoring}
                pendingLabel={t.common.adding}
                blocked={picked.length === 0}
                onClick={() => void save()}
              >
                {picked.length === 0
                  ? t.common.addPeople
                  : words.submit(picked.length)}
              </PendingButton>
            )}
          </div>
        </div>
      }
    >
      {/* Rendered before the list arrives, so the search has the focus from the start. */}
      {!everyoneIn && (
        // With large text or a phone on its side it would cover the whole list, so there it scrolls along.
        <div className="-top-1 z-1 -mx-2 grid gap-2 bg-popover px-2 pt-2 pb-2 [@media(height>=36rem)]:sticky">
          {failure !== null && (
            <p role="alert" className="text-sm text-destructive-text">
              {problemMessage(failure, t.common.nobodyAdded)}
            </p>
          )}
          <SearchField
            label={words.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              // Type a few letters, press Enter, type the next name. The same part again: the next who plays it.
              if (event.key !== "Enter" || shown.length === 0 || !typed) return
              event.preventDefault()
              const next = shown.find((m) => !pickedIds.includes(m.id))
              if (next) pick([next.id])
              setSearch("")
            }}
          />
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 text-sm text-muted-foreground">
            <p role="status">{words.picked(picked.length)}</p>
            {shown.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-me-3 text-foreground"
                onClick={() =>
                  (allPicked ? unpick : pick)(shown.map((m) => m.id))
                }
              >
                {allPicked ? words.unpickAll : words.pickAll(shown.length)}
              </Button>
            )}
          </div>
        </div>
      )}
      {/* As high for two names as for fifty: the search stays where it is while somebody types. */}
      <div className={everyoneIn ? undefined : "min-h-[45dvh]"}>
        <QueryState
          isLoading={members.isLoading}
          isError={members.isError}
          hasData={members.data !== undefined}
          what={words.what}
          onRetry={() => void members.refetch()}
        >
          {everyoneIn ? (
            <>
              <EmptyState kind="waiting" title={words.everyoneIsIn} />
              {inviteNewcomer}
            </>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-2">
              {typed === "" && otherShows.length > 0 && (
                <SamePeople
                  shows={otherShows}
                  canAdd={(id) => candidates.has(id)}
                  picked={pickedIds}
                  onPick={pick}
                  onUnpick={unpick}
                />
              )}
              <div className="[&>section:first-child>h3]:mt-0">
                {list(words.groups.removed, removed)}
                {list(words.groups.joinedToday, newcomers)}
                {list(words.groups.canPlay(fillable), needed)}
                {list(
                  removed.length + needed.length + newcomers.length > 0
                    ? words.groups.others
                    : words.groups.club,
                  others
                )}
                {list(t.common.notJoinedYet, invited)}
              </div>
              {typed === "" && nobodyPlays.length > 0 && (
                <p>{words.nobodyPlays(nobodyPlays)}</p>
              )}
              {shown.length === 0 && inShowAlready.length > 0 ? (
                <p>{words.alreadyIn(inShowAlready)}</p>
              ) : (
                (typed === "" || shown.length === 0) && inviteNewcomer
              )}
            </div>
          )}
        </QueryState>
      </div>
    </ResponsiveDialog>
  )
}
