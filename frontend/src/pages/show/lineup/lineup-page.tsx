import { DndContext, DragOverlay } from "@dnd-kit/core"
import { ArrowUpDown, LayoutList, Plus, Table2 } from "lucide-react"
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"

import { useGetGearQuery } from "@/app/api/endpoints/gear"
import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { SongRow } from "@/components/shared/song-row"
import { EmptyState } from "@/components/states/empty-state"
import { LiveRegion } from "@/components/states/live-region"
import { RegionError } from "@/components/states/region-error"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { SongDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { partsOfMember } from "@/contracts/logic"
import {
  lineupLayoutChanged,
  type LineupLayout,
} from "@/features/ui-preferences/ui-preferences-slice"
import { useFormat } from "@/hooks/use-format"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useIsMobile } from "@/hooks/use-mobile"
import { useNow } from "@/hooks/use-now"
import { useShowOver } from "@/hooks/use-show-over"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { useShortWait } from "@/hooks/use-short-wait"
import { useViewParams } from "@/hooks/use-view-params"
import { latePart } from "@/lib/late-part"
import { canWait } from "@/lib/needs"
import { notify } from "@/lib/notify"
import { useDeleteSong } from "@/pages/show/ideas/use-delete-song"
import { cn } from "@/lib/utils"
import { AddSectionDialog } from "@/pages/show/lineup/add-section-dialog"
import { songsToCast } from "@/pages/show/lineup/cast"
import type { Casting } from "@/pages/show/lineup/cast-dialog"
import type { LineupContext } from "@/pages/show/lineup/lineup-context"
import { LineupList } from "@/pages/show/lineup/lineup-list"
import { LineupTable } from "@/pages/show/lineup/lineup-table"
import {
  buildLineupView,
  filterLineupView,
} from "@/pages/show/lineup/lineup-view"
import { MoveMenu } from "@/pages/show/lineup/move-menu"
import { partColumns } from "@/pages/show/lineup/part-columns"
import { SectionHeader, SectionMenu } from "@/pages/show/lineup/section-header"
import { SetlistViews } from "@/pages/show/lineup/setlist-views"
import { StillToDo } from "@/pages/show/lineup/still-to-do"
import {
  useLineupActions,
  type MoveTarget,
} from "@/pages/show/lineup/use-lineup-actions"
import { useLineupDrag } from "@/pages/show/lineup/use-lineup-drag"
import { useRemoveColumn } from "@/pages/show/lineup/use-remove-column"
import { useTodos, useTodosLoading } from "@/pages/show/lineup/use-todos"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { AddPartMenu } from "@/pages/song/edit/add-part-menu"
import { useTexts } from "@/texts"

const AddSongDialog = lazy(async () => ({
  default: (await import("@/pages/show/ideas/add-song-dialog")).AddSongDialog,
}))

const castDialog = latePart(async () => {
  const code = await import("@/pages/show/lineup/cast-dialog")
  return code.CastDialog
})

/** What do we play, in which order, and who plays it. */
export default function LineupPage() {
  const t = useTexts("show")
  const { spaceId, space } = useSpaceRoute()
  const songs = useListSongsQuery(spaceId, { skip: spaceId === "" })
  const members = useListSpaceMembersQuery(spaceId, { skip: spaceId === "" })
  const isOver = useShowOver(space)
  // What is still to do stands above the songs, which would move down when it arrives.
  const { waits } = useShortWait(useTodosLoading(space))
  // A show from before there was this list has nothing to switch to.
  const gear = useGetGearQuery(spaceId, { skip: spaceId === "" || !isOver })
  const views = space &&
    (!isOver || (gear.data && gear.data.things.length > 0)) && (
      <SetlistViews spaceId={spaceId} />
    )
  // The songs come with a page of their own, so the placeholder is timed out here.
  const showsPlace = useDelayedPending(
    songs.isLoading || members.isLoading || waits
  )
  if (showsPlace || !songs.data || !members.data || !space || waits)
    return (
      <div className="space-y-6">
        {views}
        {songs.isError || members.isError ? (
          <RegionError
            what={t.lineup.what}
            onRetry={() => {
              void songs.refetch()
              void members.refetch()
            }}
          />
        ) : (
          showsPlace && <Skeleton className="h-96" />
        )}
      </div>
    )
  return (
    <Lineup
      space={space}
      songs={songs.data}
      members={members.data}
      views={views}
    />
  )
}

function Lineup({
  space,
  songs,
  members,
  views,
}: {
  space: SpaceDto
  songs: SongDto[]
  members: SpaceMemberDto[]
  /** The switch to what somebody has to bring. */
  views: ReactNode
}) {
  const { id: sid, lineup, canManage } = space
  const t = useTexts("show")
  const words = t.lineup
  const session = useSession()
  const meId = session.memberId
  const format = useFormat()
  const isWide = useMediaQuery("(min-width: 1024px)")
  const isMobile = useIsMobile()
  const dispatch = useAppDispatch()
  const chosenLayout = useAppSelector(
    (state) => state.uiPreferences.lineupLayout
  )
  const memberById = useMemo(
    () => new Map(members.map((m) => [m.memberId, m])),
    [members]
  )
  const { view: address, setView } = useViewParams()
  const isOver = useShowOver(space)
  const canArrange = canManage && !isOver
  const [arranging, setArranging] = useState(false)
  /** The section that is getting another name. */
  const [renaming, setRenaming] = useState<string>()

  const live = useMemo(() => buildLineupView(lineup, songs), [lineup, songs])
  const isEmpty = live.songCount === 0
  // Columns are about songs.
  const layout: LineupLayout =
    isWide && !isEmpty
      ? (chosenLayout ?? (canManage ? "table" : "list"))
      : "list"
  const { moveTo, returnToIdeas, announce, announcement } = useLineupActions({
    spaceId: sid,
    lineup,
  })
  const drag = useLineupDrag(live, (song, target) =>
    moveTo(song.id, song.title, target)
  )

  const todos = useTodos(space, songs, members)
  const todo = todos.find(({ key }) => key === address.todo)
  // One main button at a time: on phones the most urgent item has it, everywhere the one that is picked.
  const lead =
    todo ??
    (isMobile && !arranging ? todos.find((item) => !canWait(item)) : undefined)
  const mine = useMemo(
    () =>
      new Set(
        live.sections
          .flatMap((s) => s.songs)
          .filter((s) => meId && partsOfMember(s.parts, meId).length > 0)
          .map((s) => s.id)
      ),
    [live, meId]
  )
  // The filter earns its place only when it would hide something and leave something.
  const canFilter = mine.size > 0 && mine.size < live.songCount
  const onlyMine = canFilter && address.only === "mine"
  const shown =
    todo && todo.songIds.length > 0
      ? new Set(todo.songIds)
      : onlyMine
        ? mine
        : null
  const view = shown ? filterLineupView(live, shown) : drag.view

  const removal = useRemoval(sid, returnToIdeas)
  const focusMoved = useFocusAfterMove(live)
  const [addingSong, setAddingSong] = useState(false)
  const [addingSection, setAddingSection] = useState(false)

  const lineupSongs = live.sections.flatMap((s) => s.songs)
  // A link to "Choose who plays" opens it at once, and only once.
  const [casting, setCasting] = useState<Casting | null>(() => {
    const songIds = address.cast && canManage ? songsToCast(lineupSongs) : []
    return songIds.length > 0 ? { songIds } : null
  })
  useEffect(() => {
    if (address.cast) setView({ cast: null })
  }, [address.cast, setView])
  useEffect(() => {
    if (canManage) castDialog.loadAhead()
  }, [canManage])
  castDialog.useWanted(casting !== null, () => {
    notify.error(t.common.needsConnection)
    setCasting(null)
  })

  const summary = useRef<HTMLDivElement>(null)
  const rowCount = view.sections.reduce(
    (sum, section) => sum + section.songs.length,
    0
  )
  // The dialog counts as a row: casting the last open part takes the song out of "songs need people" behind it.
  useFocusAfterRemoval(rowCount + (casting ? 1 : 0), summary)

  // A new show has no parts yet. It starts with the club's first one, so there is something to fill in.
  const [addedParts, setAddedParts] = useState(() =>
    canManage && partColumns(lineupSongs, session.parts).length === 0
      ? session.parts.slice(0, 1)
      : []
  )
  const columns = partColumns(lineupSongs, session.parts, addedParts)
  const columnRemoval = useRemoveColumn({
    hasTable: layout === "table",
    sid,
    songs: lineupSongs,
    allSongs: songs,
    members,
    canRemove: canArrange,
    addedParts,
    setAddedParts,
    announce,
  })

  /** One after the other, in running order, from this song on. */
  const chooseWhoPlays = (song?: SongDto, part?: string) =>
    setCasting({ songIds: songsToCast(lineupSongs, song?.id), part })

  const context: LineupContext = {
    canManage,
    isOver,
    canDrag: canArrange && !shown && (isWide || arranging),
    arranging,
    meId,
    songs: lineupSongs,
    addedParts,
    removeColumn: canArrange ? columnRemoval.remove : undefined,
    members,
    member: (id) => memberById.get(id),
    songPath: (id) => `/app/shows/${sid}/songs/${id}`,
    chooseWhoPlays,
    sectionHeader: (section) => (
      <SectionHeader
        sid={sid}
        section={section}
        timing={
          section.songIds.length === 0
            ? ""
            : words.timing({
                time: format.time(
                  new Date(
                    Date.parse(space.eventAt) + section.startSec * 1000
                  ).toISOString()
                ),
                minutes: Math.round(section.seconds / 60),
                startsAbout: section.startsAbout,
                takesAbout: section.takesAbout,
              })
        }
        renaming={renaming === section.id}
        onRenamed={() => setRenaming(undefined)}
      />
    ),
    sectionMenu: (section) =>
      canManage &&
      !arranging && (
        <SectionMenu
          sid={sid}
          section={section}
          index={lineup.findIndex((s) => s.id === section.id)}
          sectionCount={lineup.length}
          onAnnounce={announce}
          renaming={renaming === section.id}
          onRename={() => setRenaming(section.id)}
        />
      ),
    rowMenu: (song) =>
      canManage && (
        <MoveMenu
          songId={song.id}
          title={song.title}
          lineup={lineup}
          onCast={() =>
            todo?.key === "unassigned"
              ? chooseWhoPlays(song)
              : setCasting({ songIds: [song.id] })
          }
          onMove={(target: MoveTarget) => {
            focusMoved(song.id)
            moveTo(song.id, song.title, target)
          }}
          onReturn={() => removal.sendBack(song)}
          onRemove={() => removal.remove(song)}
        />
      ),
  }

  const past = (action?: ReactNode) => (
    <EmptyState
      kind="waiting"
      title={words.empty.past}
      description={words.empty.pastWhy}
      action={action}
    />
  )
  if (isEmpty && !canManage) {
    if (isOver)
      return (
        <div className="space-y-6">
          {views}
          {past()}
        </div>
      )
    return (
      <div className="space-y-6">
        {views}
        <EmptyState
          kind="waiting"
          title={words.empty.title}
          description={words.empty.why}
          action={
            <Button
              nativeButton={false}
              render={<Link to={`/app/shows/${sid}/ideas`} />}
            >
              {words.empty.action}
            </Button>
          }
        />
      </div>
    )
  }

  const { needs } = t
  const ideasFirst = isEmpty && !isOver && songs.length > 0
  const addSong = canManage && !arranging && (
    <Button
      variant={lead?.action || isOver || ideasFirst ? "outline" : "default"}
      onClick={() => setAddingSong(true)}
    >
      <Plus data-icon="inline-start" aria-hidden="true" />
      {t.common.addSong}
    </Button>
  )
  const howLong = !isEmpty && (
    <div
      ref={summary}
      tabIndex={-1}
      className={cn(
        "text-muted-foreground outline-none",
        views ? "basis-full lg:order-last" : "mr-auto"
      )}
    >
      {words.length({
        songs: live.songCount,
        minutes: live.seconds > 0 ? Math.round(live.seconds / 60) : null,
        estimated: live.estimated,
      })}
    </div>
  )
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {views ? <div className="mr-auto">{views}</div> : howLong}
        {!isWide && !isEmpty && addSong}
        {views && howLong}
        <div className="flex flex-wrap items-center gap-2 empty:hidden max-lg:basis-full">
          {canFilter && !arranging && (
            <Button
              variant={onlyMine ? "default" : "outline"}
              aria-pressed={onlyMine}
              onClick={() =>
                setView({ only: onlyMine ? null : "mine", todo: null })
              }
            >
              {words.mine(mine.size)}
            </Button>
          )}
          {isWide && !isEmpty && (
            <ToggleGroup
              aria-label={words.layout}
              variant="segmented"
              size="sm"
              value={[layout]}
              onValueChange={([next]) =>
                next && dispatch(lineupLayoutChanged(next as LineupLayout))
              }
              spacing={1}
            >
              <ToggleGroupItem value="list" aria-label={words.asList}>
                <LayoutList aria-hidden="true" />
              </ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label={words.asTable}>
                <Table2 aria-hidden="true" />
              </ToggleGroupItem>
            </ToggleGroup>
          )}
          {canArrange && !isWide && live.songCount > 1 && !shown && (
            <Button
              variant={arranging ? "default" : "outline"}
              aria-pressed={arranging}
              onClick={() => setArranging(!arranging)}
            >
              <ArrowUpDown data-icon="inline-start" aria-hidden="true" />
              {arranging ? t.common.done : words.reorder}
            </Button>
          )}
          {canArrange && layout === "table" && (
            <AddPartMenu
              size="default"
              clubParts={session.parts}
              usedParts={columns}
              onAdd={(name) => setAddedParts([...addedParts, name])}
            />
          )}
          {/* On phones a new section belongs to changing the order. */}
          {canArrange && (isWide || arranging || live.songCount < 2) && (
            <Button variant="outline" onClick={() => setAddingSection(true)}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              {words.addSection}
            </Button>
          )}
          {isWide && !isEmpty && addSong}
        </div>
      </div>

      {canManage && !arranging && (
        <StillToDo
          sid={sid}
          showName={space.name}
          todos={todos}
          picked={todo}
          lead={lead}
          onPick={(key) => setView({ todo: key, only: null })}
          onCast={() => chooseWhoPlays()}
        />
      )}

      {isEmpty && (
        <div ref={summary} tabIndex={-1} className="outline-none">
          {isOver ? (
            past(addSong)
          ) : (
            <EmptyState
              kind="first-run"
              title={needs.lineup.title}
              description={
                ideasFirst
                  ? needs.lineup.whyWithIdeas(songs.length)
                  : needs.lineup.why
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {ideasFirst && (
                    <Button
                      variant={lead?.action ? "outline" : "default"}
                      nativeButton={false}
                      render={<Link to={`/app/shows/${sid}/ideas`} />}
                    >
                      {needs.lineup.actionWithIdeas}
                    </Button>
                  )}
                  {addSong}
                </div>
              }
            />
          )}
        </div>
      )}

      <DndContext {...drag.context}>
        {/* One empty section says nothing more. Several are the plan of whoever made them. */}
        {isEmpty && lineup.length < 2 ? null : layout === "table" ? (
          <LineupTable
            view={view}
            columns={columns}
            onlyGaps={todo?.key === "unassigned"}
            context={context}
          />
        ) : (
          <LineupList view={view} context={context} />
        )}
        <DragOverlay
          dropAnimation={{
            duration: 260,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {drag.active && (
            <div
              className={cn(
                "rounded-lg bg-popover px-3 shadow-lg ring-1 ring-foreground/10",
                layout === "table" && "min-w-96"
              )}
            >
              <SongRow
                to=""
                cover={drag.active.cover}
                title={drag.active.title}
                detail={drag.active.artist}
                tone={drag.active.tone}
                toneChange={drag.active.toneChange}
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <LiveRegion message={announcement} />
      <LiveRegion
        message={
          shown ? words.shown({ shown: rowCount, songs: live.songCount }) : ""
        }
      />
      {removal.dialog}
      {columnRemoval.dialog}
      {casting && (
        <castDialog.Part
          casting={casting}
          space={space}
          songs={songs}
          members={members}
          clubParts={session.parts}
          meId={meId}
          onClose={() => setCasting(null)}
          fallbackFocus={() => summary.current}
        />
      )}
      {addingSection && (
        <AddSectionDialog sid={sid} onOpenChange={setAddingSection} />
      )}
      {addingSong && (
        <Suspense>
          <AddSongDialog
            spaceId={sid}
            open
            onOpenChange={setAddingSong}
            sections={lineup}
            defaultSectionId={lineup.at(-1)?.id}
          />
        </Suspense>
      )}
    </div>
  )
}

/** After a menu move the row is mounted somewhere else: puts focus back on its menu button. */
function useFocusAfterMove(live: unknown) {
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (!pending.current) return
    document
      .querySelector<HTMLElement>(
        `[data-menu-for="${CSS.escape(pending.current)}"]`
      )
      ?.focus()
    pending.current = null
  }, [live])
  return useCallback((songId: string) => {
    pending.current = songId
  }, [])
}

/** Taking a song out of the lineup. Asks first when that loses something that Undo does not bring back. */
function useRemoval(
  sid: string,
  returnToIdeas: (id: string, title: string) => Promise<void>
) {
  const t = useTexts("show")
  const now = useNow()
  const { data: rehearsals = [] } = useListRehearsalsQuery(sid)
  const { remove, isDeleting } = useDeleteSong(sid, { fromSetlist: true })
  const [asking, setAsking] = useState<{
    song: SongDto
    kind: "back" | "delete"
  } | null>(null)
  const booked = (song: SongDto) =>
    rehearsals.filter(
      (r) => Date.parse(r.endsAt) > now && r.songIds.includes(song.id)
    ).length
  const close = () => setAsking(null)

  const count = asking ? booked(asking.song) : 0
  const { toIdeas, delete: deleteIt, deleteWhy, keep } = t.lineup
  const dialog = asking && (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && close()}
      title={
        asking.kind === "back"
          ? toIdeas.question({ song: asking.song.title })
          : t.music.deleteSong.question({ song: asking.song.title })
      }
      description={
        asking.kind === "back" ? toIdeas.why(count) : deleteWhy(count)
      }
      confirmLabel={asking.kind === "back" ? toIdeas.action : deleteIt}
      cancelLabel={keep}
      destructive={asking.kind === "delete"}
      pending={isDeleting}
      onConfirm={async () => {
        if (asking.kind === "delete")
          return void ((await remove(asking.song)) && close())
        void returnToIdeas(asking.song.id, asking.song.title)
        close()
      }}
    />
  )
  return {
    dialog,
    remove: (song: SongDto) => setAsking({ song, kind: "delete" }),
    sendBack: (song: SongDto) =>
      booked(song) > 0
        ? setAsking({ song, kind: "back" })
        : void returnToIdeas(song.id, song.title),
  }
}
