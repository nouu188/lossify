import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Heart,
  Pencil,
} from "lucide-react"
import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { Link, useLocation, useParams } from "react-router-dom"

import {
  useListSongsQuery,
  useUpdateMySongMutation,
} from "@/app/api/endpoints/songs"
import { useListSpaceMembersQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { useSpaceRoute } from "@/app/session/use-space-route"
import { BackLink } from "@/components/shared/back-link"
import { InkScope } from "@/components/shared/ink-scope"
import { ReadinessPicker } from "@/components/shared/readiness"
import { PageState } from "@/components/states/page-state"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  Readiness,
  SongDto,
  SpaceDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { drivePage, parseRecording } from "@/contracts/links"
import {
  findSongLocation,
  lineupSongIds,
  partsOfMember,
} from "@/contracts/logic"
import { usePictureDock } from "@/features/pictures/dock-context"
import { sheetFileOf } from "@/features/pictures/drive-page"
import { useShowOver } from "@/hooks/use-show-over"
import { useWayBack } from "@/hooks/use-way-back"
import { lineupSongs } from "@/lib/lineup-songs"
import { clampTempo } from "@/lib/metronome"
import { notify } from "@/lib/notify"
import { isNotFound } from "@/lib/problem"
import { CastPanel } from "@/pages/song/cast-panel"
import { KeepTempo } from "@/pages/song/keep-tempo"
import { KeyPanel } from "@/pages/song/key-panel"
import type { MetronomeControl } from "@/pages/song/metronome"
import { OutsideLink } from "@/pages/song/outside-link"
import {
  PracticeDeck,
  type RecordingControl,
} from "@/pages/song/practice/practice-deck"
import { TempoPanel } from "@/pages/song/tempo-panel"
import { useTriedPace } from "@/pages/song/use-tried-pace"
import { useTexts } from "@/texts"

const SongEditor = lazy(async () => ({
  default: (await import("@/pages/song/edit/song-editor")).SongEditor,
}))

/** How do I sing this? One page per song: listen, repeat the hard part, know the key, say how ready you are. */
export default function SongPage() {
  const t = useTexts("show")
  const { songId } = useParams()
  const { spaceId, space, error } = useSpaceRoute()
  const songs = useListSongsQuery(spaceId, { skip: spaceId === "" })
  const members = useListSpaceMembersQuery(spaceId, { skip: spaceId === "" })
  const song = songs.data?.find((s) => s.id === songId)

  if (error && isNotFound(error)) return <PageState kind="gone" />
  if (space && songs.isSuccess && !song) {
    return (
      <PageState
        kind="gone"
        title={t.song.gone}
        description={t.song.goneWhy}
        action={
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link to={`/app/shows/${spaceId}/lineup`} />}
          >
            {t.song.backToLineup}
          </Button>
        }
      />
    )
  }
  return (
    <QueryState
      isLoading={!error && (songs.isLoading || members.isLoading || !space)}
      isError={songs.isError || members.isError || error !== undefined}
      hasData={
        song !== undefined && members.data !== undefined && space !== undefined
      }
      what={t.song.what}
      onRetry={() => {
        void songs.refetch()
        void members.refetch()
      }}
      skeleton={<Skeleton className="mx-auto mt-14 h-96 max-w-6xl" />}
    >
      {song && space && members.data && (
        <Song
          key={song.id}
          song={song}
          songs={songs.data ?? []}
          members={members.data}
          space={space}
        />
      )}
    </QueryState>
  )
}

function Song({
  song,
  songs,
  members,
  space,
}: {
  song: SongDto
  songs: SongDto[]
  members: SpaceMemberDto[]
  space: SpaceDto
}) {
  const t = useTexts("show")
  const { memberId: meId, parts: clubParts } = useSession()
  const lineup = useMemo(
    () => lineupSongs(space.lineup, songs),
    [space.lineup, songs]
  )
  const isOver = useShowOver(space)
  const [editing, setEditing] = useState(false)
  const tried = useTriedPace(song)
  // Two pulses that do not match help nobody: the recording and the metronome take turns.
  const recording = useRef<RecordingControl>(null)
  const metronome = useRef<MetronomeControl>(null)
  /** Somebody may tap along with a recording that plays slower than it was made. */
  const realTempo = (tapped: number) =>
    clampTempo(tapped / (recording.current?.speed() ?? 1))
  const takeTap = (tapped: number) => tried.change({ tempo: realTempo(tapped) })
  const edit = () => {
    metronome.current?.stop()
    setEditing(true)
  }

  const order = lineupSongIds(space.lineup)
  const place = order.indexOf(song.id)
  const isMyIdea =
    place === -1 && meId !== null && song.proposedBy?.memberId === meId
  /** Everything but who plays what. */
  const canEdit = space.canManage || isMyIdea
  const section = findSongLocation(space.lineup, song.id)
  const myParts = meId ? partsOfMember(song.parts, meId) : []
  const pathOf = (id: string) => `/app/shows/${space.id}/songs/${id}`
  const wayBack = useWayBack(
    `/app/shows/${space.id}`,
    `/app/shows/${space.id}/${place === -1 ? "ideas" : "lineup"}`
  )

  return (
    <InkScope
      ink={song.cover.ink}
      className="mx-auto w-full max-w-6xl pb-dock md:px-8"
    >
      <title>{`${song.title} · Lossify`}</title>
      <nav
        aria-label={t.song.buttons}
        className="flex min-h-14 flex-wrap items-center gap-1 px-2 py-1 md:min-h-20 md:px-0"
      >
        <div className="flex min-w-0 grow basis-28">
          <BackLink {...wayBack} className="max-md:ml-0">
            {space.name}
          </BackLink>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {canEdit && (
            <Button variant="outline" onClick={edit}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              {t.common.edit}
            </Button>
          )}
          {place !== -1 && (
            <div className="flex gap-1">
              <StepLink
                label={t.music.previousSong}
                to={order[place - 1] && pathOf(order[place - 1])}
              >
                <ChevronLeft aria-hidden="true" />
              </StepLink>
              <StepLink
                label={t.music.nextSong}
                to={order[place + 1] && pathOf(order[place + 1])}
              >
                <ChevronRight aria-hidden="true" />
              </StepLink>
            </div>
          )}
        </div>
      </nav>

      <PracticeDeck
        ref={recording}
        song={song}
        members={members}
        meId={meId}
        onAddRecording={canEdit ? edit : undefined}
        onPlay={() => metronome.current?.stop()}
        onTap={takeTap}
        tapResult={
          <>
            <p>
              <strong>{t.song.tempo.withUnit(tried.pace.tempo)}</strong>
            </p>
            {tried.changed && (
              <KeepTempo
                song={song}
                changed={tried.changed}
                canSave={canEdit}
                variant="ink-outline"
                size="sm"
                onKept={() => recording.current?.focus()}
              />
            )}
          </>
        }
        heading={
          <>
            <h1 className="font-poster text-[clamp(1.75rem,1.2rem+2.4vw,3.25rem)] leading-[1.12] wrap-anywhere">
              {song.title}
            </h1>
            {song.artist && (
              <p className="mt-1.5 font-semibold md:text-lg">{song.artist}</p>
            )}
            <p className="md:text-lg">
              {section
                ? t.song.place({
                    number: place + 1,
                    songs: order.length,
                    section: space.lineup[section.sectionIndex].name,
                  })
                : t.song.idea}
            </p>
          </>
        }
      />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 px-4 md:mt-10 md:px-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        {/* Right under the recording on a phone, where people practise with both. On a laptop below who plays what. */}
        {song.chartUrl && (
          <section className="lg:col-start-2 lg:row-start-2">
            <h2 className="font-poster text-section">{t.music.sheet}</h2>
            <SheetMusic song={song} href={song.chartUrl} />
          </section>
        )}
        <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {meId && myParts.length > 0 && (
            <MyPart song={song} meId={meId} parts={myParts} isOver={isOver} />
          )}
          {meId && place === -1 && !isOver && (
            <LikeIdea song={song} meId={meId} />
          )}
          <KeyPanel
            song={song}
            meId={meId}
            nameOf={(id) => members.find((m) => m.memberId === id)?.name}
          />
          <TempoPanel
            song={song}
            canSave={canEdit}
            tried={tried}
            metronome={metronome}
            onTap={takeTap}
            onSound={() => recording.current?.stop()}
            onTapAlong={
              parseRecording(song.recordingUrl)?.provider === "youtube"
                ? () => recording.current?.play()
                : undefined
            }
          />
        </div>
        <div className="min-w-0 space-y-10 lg:col-start-2 lg:row-start-1">
          <CastPanel
            song={song}
            songs={lineup}
            members={members}
            clubParts={clubParts}
            meId={meId}
            canManage={space.canManage}
            isOver={isOver}
          />
          {song.notes && (
            <section>
              <h2 className="font-poster text-section">{t.music.notes}</h2>
              <p className="mt-2 max-w-prose text-pretty wrap-anywhere whitespace-pre-line">
                {song.notes}
              </p>
            </section>
          )}
        </div>
      </div>

      {editing && (
        <Suspense>
          <SongEditor
            song={song}
            songs={songs}
            members={members}
            canCast={space.canManage}
            realTempo={realTempo}
            onClose={() => setEditing(false)}
          />
        </Suspense>
      )}
    </InkScope>
  )
}

/** A file in Google Drive opens beside the page. Any other link leads to its site. */
function SheetMusic({ song, href }: { song: SongDto; href: string }) {
  const { music: t } = useTexts()
  const { docked, isDrawn, open, close } = usePictureDock()
  const file = sheetFileOf(href)
  if (!file)
    return (
      <OutsideLink href={href} icon={FileText} className="mt-3">
        {t.openSheet}
      </OutsideLink>
    )
  const isOpen =
    isDrawn &&
    docked !== null &&
    "songId" in docked.from &&
    docked.from.songId === song.id
  const show = (button: Element) =>
    open(
      { spaceId: song.spaceId, from: { songId: song.id }, driveId: null },
      button
    )
  return (
    <div className="mt-3 flex flex-col items-start gap-1">
      <Button
        variant="outline"
        data-docks=""
        aria-expanded={isOpen}
        onClick={(event) => (isOpen ? close() : show(event.currentTarget))}
      >
        <FileText data-icon="inline-start" aria-hidden="true" />
        {t.openSheet}
      </Button>
      <a
        href={drivePage(file)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-8 items-center gap-1.5 text-sm font-semibold underline underline-offset-4 pointer-coarse:min-h-11"
      >
        {t.openWholeSheet}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </div>
  )
}

function StepLink({
  label,
  to,
  children,
}: {
  label: string
  to: string | undefined
  children: ReactNode
}) {
  const { state } = useLocation()
  if (!to) {
    return (
      <Button variant="ghost" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    )
  }
  // Replaces the entry, so Back returns to the list however many songs were paged through.
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      nativeButton={false}
      render={<Link to={to} replace state={state} />}
    >
      {children}
    </Button>
  )
}

function useMyTake(song: SongDto, meId: string) {
  const t = useTexts()
  const [save] = useUpdateMySongMutation()
  const mine = song.takes.find((take) => take.memberId === meId)
  const update = async (body: {
    liked?: boolean
    readiness?: Readiness | null
  }) => {
    try {
      await save({
        sid: song.spaceId,
        songId: song.id,
        memberId: meId,
        body,
      }).unwrap()
    } catch (error) {
      notify.failed(error, t.common.notSaved, {
        retry: () => void update(body),
      })
    }
  }
  return { mine, update }
}

function MyPart({
  song,
  meId,
  parts,
  isOver,
}: {
  song: SongDto
  meId: string
  parts: string[]
  /** Nobody asks anymore how ready they are. */
  isOver: boolean
}) {
  const t = useTexts("show")
  const { mine, update } = useMyTake(song, meId)
  return (
    <section>
      <h2 className="font-poster text-section">{t.song.you({ parts })}</h2>
      {!isOver && (
        <>
          <p className="mt-1 mb-3 text-muted-foreground">{t.song.howReady}</p>
          <ReadinessPicker
            value={mine?.readiness ?? null}
            songTitle={song.title}
            onChange={(readiness) => void update({ readiness })}
            className="max-w-md"
          />
        </>
      )}
    </section>
  )
}

function LikeIdea({ song, meId }: { song: SongDto; meId: string }) {
  const t = useTexts("show")
  const { mine, update } = useMyTake(song, meId)
  const liked = mine?.liked === true
  const likes = song.takes.filter((take) => take.liked).length
  return (
    <section>
      <h2 className="font-poster text-section">{t.song.shouldWe}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant={liked ? "default" : "outline"}
          aria-pressed={liked}
          onClick={() => void update({ liked: !liked })}
        >
          <Heart
            data-icon="inline-start"
            className={liked ? "fill-current" : undefined}
            aria-hidden="true"
          />
          {liked ? t.song.liked : t.song.like}
        </Button>
        <p className="text-muted-foreground">{t.song.likes(likes)}</p>
      </div>
    </section>
  )
}
