import { Plus } from "lucide-react"
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from "react"

import { useGetGearQuery } from "@/app/api/endpoints/gear"
import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { CopyButton } from "@/components/shared/copy-button"
import { EmptyState } from "@/components/states/empty-state"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  GearDto,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { isFinalized } from "@/contracts/logic"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useNow } from "@/hooks/use-now"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useShortWait } from "@/hooks/use-short-wait"
import { useShowOver } from "@/hooks/use-show-over"
import { chatLinks } from "@/lib/chat-links"
import { buildGearMessage, buildGearReminder } from "@/lib/chat-messages"
import { gearTime, isBringDay, withNoteBehind } from "@/lib/gear"
import { givenName, memberName } from "@/lib/names"
import { asksForGearAnswers } from "@/lib/needs"
import { cn } from "@/lib/utils"
import { AddGearDialog } from "@/pages/show/gear/add-gear-dialog"
import { GearDayRow } from "@/pages/show/gear/gear-day-row"
import { GearLine } from "@/pages/show/gear/gear-line"
import { GearNoteDialog } from "@/pages/show/gear/gear-note-dialog"
import { useGearOrder } from "@/pages/show/gear/gear-order"
import {
  canChooseByPlayers,
  carriedBy,
  chooseByPlayers,
} from "@/pages/show/gear/gear-people"
import { GearTimeDialog } from "@/pages/show/gear/gear-time-dialog"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { toTellOf } from "@/pages/show/gear/to-tell"
import { rehearsalsThere } from "@/pages/show/gear/rehearsals-there"
import { useGear } from "@/pages/show/gear/use-gear"
import { SetlistViews } from "@/pages/show/lineup/setlist-views"
import { focusNextPlace } from "@/pages/song/focus-next-place"
import { useTexts } from "@/texts"

/** The second view of the setlist: who brings what, what is at the venue, and on the day what has arrived. */
export default function GearPage() {
  const { gear: words } = useTexts("show")
  const { spaceId, space } = useSpaceRoute()
  const skip = !spaceId
  const gear = useGetGearQuery(spaceId, { skip })
  const members = useListSpaceMembersQuery(spaceId, { skip })
  // Who plays what is only for the names that admins are offered.
  const songs = useListSongsQuery(spaceId, { skip: !space?.canManage })
  // The list comes with a page of its own, so the placeholder is timed out here.
  const showsPlace = useDelayedPending(
    gear.isLoading || members.isLoading || songs.isLoading
  )
  if (
    showsPlace ||
    !space ||
    !gear.data ||
    !members.data ||
    (space.canManage && !songs.data && !songs.isError)
  )
    return (
      <div className="space-y-6">
        {spaceId && <SetlistViews spaceId={spaceId} />}
        {gear.isError || members.isError ? (
          <RegionError
            what={words.what}
            onRetry={() => {
              void gear.refetch()
              void members.refetch()
            }}
          />
        ) : (
          showsPlace && <Skeleton className="h-96" />
        )}
      </div>
    )
  return (
    <Gear
      key={spaceId}
      space={space}
      gear={gear.data}
      members={members.data}
      songs={(songs.data ?? []).filter((s) => isFinalized(space.lineup, s.id))}
    />
  )
}

type Dialog = { kind: "add" | "time" } | { kind: "note"; thing: string }

function Gear({
  space,
  gear,
  members,
  songs,
}: {
  space: SpaceDto
  gear: GearDto
  members: SpaceMemberDto[]
  /** Of the setlist. */
  songs: SongDto[]
}) {
  const t = useTexts("show")
  const words = t.gear
  const { canManage } = space
  const { me, memberId } = useSession()
  const meId = memberId ?? ""
  const now = useNow()
  const format = useFormat()
  const isWide = useMediaQuery("(min-width: 1024px)")
  const isOver = useShowOver(space)
  const onDay = !isOver && isBringDay(gear, space, format.timeZone, now)
  const isPlanning = canManage && !isOver && !onDay
  const { things } = gear
  const { own, others } = useGearOrder(gear, {
    meId,
    canManage,
    phase: isOver ? "over" : onDay ? "day" : "planning",
  })

  const [dialog, setDialog] = useState<Dialog | null>(null)
  // Asked for with the page, so that the dialog opens as tall as it stays.
  const rehearsals = useListRehearsalsQuery(space.id, {
    skip: !canManage || isOver,
  })
  const { waits } = useShortWait(rehearsals.isLoading)
  const list = useRef<HTMLElement>(null)
  /** In the row beside the one that has the keyboard: there it goes on when that row leaves. */
  const beside = useRef<HTMLElement>(null)
  const count = useRef<HTMLParagraphElement>(null)
  useFocusAfterRemoval(things.length, beside)
  useFocusAfterRemoval(things.length, count)
  const rememberRow = ({ target }: FocusEvent<HTMLElement>) => {
    const menus = [
      ...(list.current?.querySelectorAll<HTMLElement>("[data-more]") ?? []),
    ]
    const at = menus.findIndex((menu) => menu.closest("li")?.contains(target))
    if (at >= 0) beside.current = menus[at + 1] ?? menus[at - 1] ?? null
  }
  const nameOf = (id: string) => memberName(t, members, id)
  const actions = useGear(space, {
    memberId: meId,
    name: me?.user.name ?? "",
  })

  /** Whom the reader has chosen and not told yet. The app tells nobody, so they have to. */
  const untold = toTellOf(meId, space.id)
  const [chosen, setChosen] = useState(untold.read)
  const remember = (ids: string[]) => {
    untold.add(ids)
    setChosen((before) => [...new Set([...before, ...ids])])
  }
  const waitsFor = (id: string) =>
    things.filter(
      (thing) =>
        !thing.isHere &&
        thing.bringers.some((b) => b.memberId === id && b.answer === null)
    )
  const silent = members.filter(
    (m) => m.memberId !== meId && waitsFor(m.memberId).length > 0
  )
  const toTell = silent.filter((m) => chosen.includes(m.memberId))

  const tools: GearTools = {
    space,
    meId,
    canManage,
    isMember: members.some((m) => m.memberId === meId),
    isOver,
    members,
    nameOf,
    carried: carriedBy(things),
    actions,
    choose: (name, memberIds) => {
      const thing = things.find((x) => x.name === name)
      if (!thing) return
      const before = thing.bringers.map((b) => b.memberId)
      const added = memberIds.filter((id) => !before.includes(id))
      const staying = thing.bringers.filter((b) => b.answer !== "no")
      remember(added)
      actions.choose(
        thing,
        memberIds,
        added.length === 1 && memberIds.length === staying.length + 1
          ? nameOf(added[0])
          : undefined
      )
    },
    editNote: (thing) => setDialog({ kind: "note", thing }),
  }

  const link = chatLinks.gear(space.id)
  const day = format.dayOf(space.eventAt)
  const by = gearTime(format, gear.bringBy, space)
  const wholeList = () =>
    buildGearMessage(
      t,
      {
        showName: space.name,
        day,
        time: format.time(space.eventAt),
        venue: space.venue,
        by,
        link,
      },
      things.map((thing) => ({
        ...thing,
        people: thing.bringers.map(({ memberId, answer = null }) => ({
          name: nameOf(memberId),
          answer,
        })),
      })),
      { onDay }
    )
  const reminder = (people: SpaceMemberDto[]) =>
    buildGearReminder(t, {
      names: people.map((p) => p.name),
      showName: space.name,
      day,
      link,
      things:
        people.length === 1
          ? {
              venue: space.venue,
              by,
              names: waitsFor(people[0].memberId).map(withNoteBehind),
            }
          : undefined,
    })

  // The button is gone once it has done its work: on to what is still open, or to telling them.
  const hasChosenAll = useRef(false)
  useEffect(() => {
    if (!hasChosenAll.current) return
    hasChosenAll.current = false
    if (list.current) focusNextPlace(list.current)
  }, [things])

  const canChooseAll =
    isPlanning &&
    things.every((x) => x.bringers.length === 0 && !x.atVenue) &&
    things.some((x) => canChooseByPlayers(x, songs, members))
  const add = canManage && (
    <Button
      variant={things.length === 0 && !isOver ? "default" : "outline"}
      onClick={() => setDialog({ kind: "add" })}
    >
      <Plus data-icon="inline-start" aria-hidden="true" />
      {words.add}
    </Button>
  )
  const buttons = canManage && !isOver && things.length > 0 && (
    <div className="flex flex-wrap items-center gap-2 max-lg:basis-full">
      {canChooseAll && (
        <Button
          onClick={() => {
            const choices = chooseByPlayers(things, songs, members)
            hasChosenAll.current = true
            remember(choices.flatMap((choice) => choice.memberIds))
            actions.chooseAll(choices)
          }}
        >
          {words.chooseByPlayers}
        </Button>
      )}
      <CopyButton
        size="default"
        what={t.shared.send.gear}
        text={wholeList()}
        onSent={untold.clear}
      />
    </div>
  )

  const row = (thing: GearDto["things"][number]) =>
    onDay && canManage ? (
      <GearDayRow key={thing.name} thing={thing} tools={tools} />
    ) : (
      <GearLine key={thing.name} thing={thing} songs={songs} tools={tools} />
    )
  const noted =
    dialog?.kind === "note" && things.find((x) => x.name === dialog.thing)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="mr-auto">
          <SetlistViews spaceId={space.id} />
        </div>
        {isWide && buttons}
        {add}
        {things.length > 0 && (
          <div className="grid basis-full gap-1 text-muted-foreground">
            <Count ref={count} things={things} onDay={onDay} isOver={isOver} />
            {!isOver && (
              <BringBy
                by={by}
                venue={space.venue}
                onChange={
                  canManage ? () => setDialog({ kind: "time" }) : undefined
                }
              />
            )}
            {gear.dayChanged && !isOver && <p>{words.dayChanged}</p>}
          </div>
        )}
        {!isWide && buttons}
      </div>

      {isPlanning &&
        silent.length > 0 &&
        asksForGearAnswers(
          format.daysUntil(gear.bringBy ?? space.eventAt, now)
        ) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-muted p-3 md:p-4">
            <p className="min-w-0 flex-1 basis-64 text-pretty">
              {words.silent({ names: silent.map((p) => p.name) })}
            </p>
            <CopyButton
              what={t.shared.send.reminder}
              text={reminder(silent)}
              onSent={untold.clear}
            />
          </div>
        )}

      {things.length === 0 ? (
        <EmptyState
          kind="waiting"
          title={isOver ? words.empty.over : words.empty.title}
          description={
            isOver
              ? words.empty.overWhy
              : canManage
                ? words.empty.forAdmin
                : words.empty.forMember
          }
        />
      ) : (
        // One section, or the keyboard does not find the next open thing.
        <section
          ref={list}
          aria-label={words.title}
          onFocus={rememberRow}
          className={cn(
            "@container/gear space-y-8",
            // On a phone the message with Undo lies over the end of the screen. The next thing to do stands above it, also
            // when it is the last one of the page.
            "max-md:[&_[data-place]_button]:scroll-mb-48 max-md:[&_[data-places-done]]:scroll-mb-48",
            isPlanning && toTell.length > 0 && "max-md:pb-24"
          )}
        >
          {own.length > 0 && <Group title={words.yours}>{own.map(row)}</Group>}
          {others.length > 0 && (
            <Group
              title={own.length > 0 ? words.others : words.title}
              isHidden={own.length === 0}
            >
              {others.map(row)}
            </Group>
          )}
          {isPlanning && toTell.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-muted p-3 md:p-4">
              <p className="min-w-0 flex-1 basis-64 text-pretty">
                {words.tellThemWhy}
              </p>
              <CopyButton
                size="default"
                variant="default"
                data-places-done=""
                what={
                  toTell.length === 1
                    ? t.shared.send.messageFor({
                        name: givenName(toTell[0].name),
                      })
                    : t.shared.send.gear
                }
                text={toTell.length === 1 ? reminder(toTell) : wholeList()}
                onSent={untold.clear}
              />
            </div>
          )}
        </section>
      )}

      {dialog?.kind === "add" && (
        <AddGearDialog
          spaceId={space.id}
          gear={gear}
          actions={actions}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "time" && !waits && (
        <GearTimeDialog
          space={space}
          rehearsals={rehearsalsThere(rehearsals.data ?? [], space, now)}
          bringBy={gear.bringBy}
          setTime={actions.setTime}
          onClose={() => setDialog(null)}
        />
      )}
      {noted && (
        <GearNoteDialog
          thing={noted}
          setNote={actions.setNote}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

/** The names of what is missing on the day, as long as they are few. */
const NAMED = 3

function Count({
  ref,
  things,
  onDay,
  isOver,
}: {
  ref: RefObject<HTMLParagraphElement | null>
  things: GearDto["things"]
  onDay: boolean
  isOver: boolean
}) {
  const words = useTexts("show").gear
  const open = things.filter((thing) => thing.isOpen && !isOver)
  const missing = things.filter((thing) => !thing.isHere)
  return (
    <p ref={ref} tabIndex={-1} className="text-pretty outline-none">
      {onDay
        ? words.here({
            here: things.length - missing.length,
            things: things.length,
            only: things.length === 1 ? things[0].name : null,
            missing:
              missing.length <= NAMED ? missing.map((thing) => thing.name) : [],
          })
        : words.count({
            open: open.length,
            things: things.length,
            only: open.length === 1 ? open[0].name : null,
          })}
    </p>
  )
}

/** When everything has to be there. */
function BringBy({
  by,
  venue,
  onChange,
}: {
  by: ReturnType<typeof gearTime>
  venue: string
  onChange?: () => void
}) {
  const t = useTexts("show")
  if (!by && !onChange) return null
  return (
    // The button stays beside a sentence of two lines. Only large text sends it below.
    <div className="flex flex-wrap items-center gap-x-4">
      <p className="max-w-fit min-w-0 flex-1 basis-44 text-pretty">
        {by
          ? t.gear.time({ venue, time: by.time, day: by.day })
          : t.gear.noTime}
      </p>
      {onChange && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={
            by ? `${t.common.change}: ${t.gear.when.title}` : undefined
          }
          onClick={onChange}
          className="-ml-2 px-2 text-foreground"
        >
          {by ? t.common.change : t.gear.addTime}
        </Button>
      )}
    </div>
  )
}

function Group({
  title,
  isHidden = false,
  children,
}: {
  title: string
  isHidden?: boolean
  children: React.ReactNode
}) {
  return (
    <div>
      <h2 className={cn(isHidden ? "sr-only" : "font-poster text-section")}>
        {title}
      </h2>
      <ul className="divide-y divide-border/60">{children}</ul>
    </div>
  )
}
