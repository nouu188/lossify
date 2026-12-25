import { Plus } from "lucide-react"
import { lazy, Suspense, useRef, useState } from "react"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/states/empty-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { LineupSection, SongDto, SpaceMemberDto } from "@/contracts/api"
import { lineupSongIds, normalizeText } from "@/contracts/logic"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useShowOver } from "@/hooks/use-show-over"
import {
  likesOf,
  readIdeaSort,
  rememberIdeaSort,
  sortIdeas,
  type IdeaSort,
} from "@/pages/show/ideas/idea-order"
import { IdeaRow } from "@/pages/show/ideas/idea-row"
import { useDeleteSong } from "@/pages/show/ideas/use-delete-song"
import { useTexts } from "@/texts"

const AddSongDialog = lazy(() =>
  import("@/pages/show/ideas/add-song-dialog").then((module) => ({
    default: module.AddSongDialog,
  }))
)

/** A filter only helps once the list is longer than a screen. */
const FILTER_FROM = 9

/** "What would we love to play?" Songs people suggested that are not in the lineup. */
export default function IdeasPage() {
  const t = useTexts("show")
  const { spaceId, space, canManage, error, refetch } = useSpaceRoute()
  const songs = useListSongsQuery(spaceId, { skip: spaceId === "" })
  const members = useListSpaceMembersQuery(spaceId, { skip: spaceId === "" })
  const [adding, setAdding] = useState(false)
  const isOver = useShowOver(space)

  const inLineup = new Set(lineupSongIds(space?.lineup ?? []))
  const ideas = (songs.data ?? []).filter((song) => !inLineup.has(song.id))
  const heading = useRef<HTMLHeadingElement>(null)
  useFocusAfterRemoval(ideas.length, heading)
  const addButton = (
    <Button
      variant={isOver ? "outline" : "default"}
      onClick={() => setAdding(true)}
    >
      <Plus data-icon="inline-start" aria-hidden="true" />
      {t.ideas.add}
    </Button>
  )

  return (
    <QueryState
      isLoading={(!space && !error) || songs.isLoading || members.isLoading}
      isError={error !== undefined || songs.isError || members.isError}
      hasData={
        space !== undefined &&
        songs.data !== undefined &&
        members.data !== undefined
      }
      what={t.ideas.what}
      onRetry={() => {
        void refetch()
        void songs.refetch()
        void members.refetch()
      }}
      skeleton={
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-18" />
          <Skeleton className="h-18" />
          <Skeleton className="h-18" />
        </div>
      }
    >
      <section>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h2
            ref={heading}
            tabIndex={-1}
            className="font-poster text-section outline-none"
          >
            {t.ideas.title}
          </h2>
          {ideas.length > 0 && addButton}
        </div>
        {ideas.length > 0 ? (
          <IdeaList
            spaceId={spaceId}
            ideas={ideas}
            members={members.data ?? []}
            sections={space?.lineup ?? []}
            canManage={canManage}
            isOver={isOver}
          />
        ) : isOver ? (
          <EmptyState
            kind="waiting"
            title={t.ideas.emptyOver}
            description={t.ideas.emptyOverWhy}
          />
        ) : (
          <EmptyState
            kind="first-run"
            title={t.ideas.empty}
            description={t.ideas.emptyWhy}
            action={addButton}
          />
        )}
      </section>
      <Suspense>
        <AddSongDialog
          spaceId={spaceId}
          open={adding}
          onOpenChange={setAdding}
          sections={canManage ? space?.lineup : undefined}
          defaultSectionId={null}
        />
      </Suspense>
    </QueryState>
  )
}

function IdeaList({
  spaceId,
  ideas,
  members,
  sections,
  canManage,
  isOver,
}: {
  spaceId: string
  ideas: SongDto[]
  members: SpaceMemberDto[]
  sections: LineupSection[]
  canManage: boolean
  isOver: boolean
}) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const { remove: deleteIdea } = useDeleteSong(spaceId)
  const [sort, setSort] = useState(readIdeaSort)
  const [filter, setFilter] = useState("")
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<SongDto | null>(null)

  const [firstSeen, setFirstSeen] = useState<Record<string, number>>({})
  const unseen = ideas.filter((song) => !(song.id in firstSeen))
  if (unseen.length > 0)
    setFirstSeen({
      ...firstSeen,
      ...Object.fromEntries(unseen.map((song) => [song.id, likesOf(song)])),
    })

  const people = new Map(members.map((member) => [member.memberId, member]))
  const words = normalizeText(filter)
  const shown = sortIdeas(ideas, sort, firstSeen).filter((song) =>
    normalizeText(`${song.title} ${song.artist}`).includes(words)
  )
  /** Somebody is on a part, or somebody else likes it. */
  const matters = (song: SongDto) =>
    song.parts.some((part) => part.memberIds.length > 0) ||
    song.takes.some((take) => take.liked && take.memberId !== memberId)

  const changeSort = (next: IdeaSort) => {
    setSort(next)
    setFirstSeen({})
    rememberIdeaSort(next)
  }

  return (
    <>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-pretty text-muted-foreground">
          {isOver ? t.ideas.hintOver : t.ideas.hint}
        </p>
        {ideas.length > 1 && (
          <ToggleGroup
            aria-label={t.ideas.order}
            variant="segmented"
            size="sm"
            spacing={1}
            value={[sort]}
            onValueChange={([next]) => next && changeSort(next as IdeaSort)}
          >
            <ToggleGroupItem value="liked">{t.ideas.mostLiked}</ToggleGroupItem>
            <ToggleGroupItem value="newest">{t.ideas.newest}</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {ideas.length >= FILTER_FROM && (
        <Input
          type="search"
          aria-label={t.ideas.find}
          placeholder={t.ideas.findWhat}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          autoComplete="off"
          className="mt-4 md:max-w-sm"
        />
      )}
      <ul className="@container/ideas mt-3 divide-y">
        {shown.map((song) => (
          <IdeaRow
            key={song.id}
            song={song}
            people={people}
            sections={sections}
            canManage={canManage}
            playing={playingId === song.id}
            onPlay={(play) => setPlayingId(play ? song.id : null)}
            onDelete={() =>
              matters(song) ? setDeleting(song) : void deleteIdea(song)
            }
          />
        ))}
      </ul>
      {shown.length === 0 && (
        <p role="status" className="py-8 text-center text-muted-foreground">
          {t.ideas.noMatch({ find: filter })}
        </p>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t.music.deleteSong.question({ song: deleting?.title ?? "" })}
        description={t.ideas.deleteWhy}
        confirmLabel={t.ideas.delete}
        cancelLabel={t.common.keepIt}
        destructive
        onConfirm={() => {
          if (deleting) void deleteIdea(deleting)
          setDeleting(null)
        }}
      />
    </>
  )
}
