import { ChevronDown } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"

import { useGetHomeQuery } from "@/app/api/endpoints/home"
import { useListSongsQuery } from "@/app/api/endpoints/songs"
import {
  useGetSpaceQuery,
  useListSpaceMembersQuery,
  useListSpacesQuery,
} from "@/app/api/endpoints/spaces"
import { ReadinessMark } from "@/components/shared/readiness"
import { SongRow } from "@/components/shared/song-row"
import { Button } from "@/components/ui/button"
import type { AiStatusDto } from "@/contracts/ai"
import type { HomeDto, SpaceDto, SpaceSummaryDto } from "@/contracts/api"
import { showPhase } from "@/contracts/logic"
import { songsToPractise } from "@/features/ai/songs-to-practise"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useShortWait } from "@/hooks/use-short-wait"
import { cn } from "@/lib/utils"
import { useTodos, useTodosLoading } from "@/pages/show/lineup/use-todos"
import { useTexts } from "@/texts"

interface Question {
  id: string
  label: string
  answer: ReactNode
}

/** The questions people ask most, answered from the club's own data. No AI, no waiting, always there. */
export function QuickAnswers({
  status,
  workspaceId,
  spaceId,
  onTurnOn,
  onNavigate,
}: {
  status: AiStatusDto | undefined
  workspaceId: string
  spaceId: string | undefined
  onTurnOn: () => void
  onNavigate: () => void
}) {
  const { assistant: t } = useTexts("ai")
  const now = useNow()
  const { timeZone } = useFormat()
  const isAhead = ({ eventAt }: SpaceSummaryDto) =>
    showPhase(Date.parse(eventAt), now, timeZone) !== "past"
  const { data, isLoading } = useGetHomeQuery(workspaceId)
  // The first answer is open: the questions below it would move down when it arrives.
  const { waits } = useShortWait(isLoading)
  // The server also has a show for a day after it is over.
  const home = data && {
    ...data,
    shows: data.shows.filter(({ space }) => isAhead(space)),
  }
  const { data: opened } = useGetSpaceQuery(spaceId ?? "", { skip: !spaceId })
  // Nothing is missing in a show that is over, and nobody plans a rehearsal for it.
  const space = opened && isAhead(opened) ? opened : undefined
  const [openId, setOpenId] = useState<string | null>("practise")
  const canTurnOn = status?.configured && status.enabled

  const questions: Question[] = [
    {
      id: "practise",
      label: t.questions.practise,
      answer: home && <Practise home={home} workspaceId={workspaceId} />,
    },
    {
      id: "rehearsal",
      label: t.questions.rehearsal,
      answer: home && <NextRehearsal home={home} />,
    },
    ...(space?.canManage
      ? [
          {
            id: "open",
            label: t.questions.missingIn({ show: space.name }),
            answer: <StillMissing space={space} />,
          },
        ]
      : []),
    {
      id: "find",
      label: t.questions.findTime,
      answer: <FindTime space={space} />,
    },
  ]

  if (waits) return null
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <ul
        className="divide-y"
        // A link inside an answer leads somewhere: get out of the way.
        onClick={(event) =>
          event.target instanceof Element &&
          event.target.closest("a") &&
          onNavigate()
        }
      >
        {questions.map(({ id, label, answer }) => {
          const open = openId === id
          return (
            <li key={id}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : id)}
                className="flex min-h-13 w-full items-center gap-3 text-left text-base font-semibold -outline-offset-2"
              >
                <span className="flex-1 text-pretty">{label}</span>
                <ChevronDown
                  className={cn(
                    "size-5 shrink-0 text-muted-foreground transition-transform duration-(--duration-base)",
                    open && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>
              {open && (
                <div className="pb-4 text-base text-pretty md:text-sm">
                  {answer}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="border-t pt-3 text-xs text-muted-foreground">
        {t.quick.source}
      </p>

      {canTurnOn ? (
        <div className="mt-4 grid justify-items-start gap-3 rounded-xl bg-muted p-4 text-base md:text-sm">
          <p>{t.does}</p>
          <Button onClick={onTurnOn}>{t.turnOn}</Button>
        </div>
      ) : (
        status?.configured && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t.quick.offInClub}
          </p>
        )
      )}
    </div>
  )
}

function Practise({
  home,
  workspaceId,
}: {
  home: HomeDto
  workspaceId: string
}) {
  const { quick: t } = useTexts("ai").assistant
  const format = useFormat()
  const songs = songsToPractise(home).slice(0, 4)
  const { data: shows } = useListSpacesQuery(workspaceId, {
    skip: home.shows.length > 0,
  })
  if (songs.length === 0) {
    if (home.shows.length === 0 && !shows) return null
    const onStage = home.shows.some((s) => s.songs.length > 0)
    const wasInOne = shows?.some((show) => show.myRole)
    if (onStage) return <p>{t.allReady}</p>
    if (wasInOne) return <p>{t.noShowAhead}</p>
    const inCharge = home.shows.some((s) => s.space.canManage)
    return <p>{t.noSong({ inCharge })}</p>
  }
  return (
    <ul>
      {songs.map(({ song, show, rehearsal }) => (
        <li key={song.songId}>
          <SongRow
            to={`/app/shows/${show.id}/songs/${song.songId}`}
            cover={song.cover}
            title={song.title}
            tone={song.tone}
            toneChange={song.toneChange}
            detail={
              <span className="flex items-center gap-2">
                <ReadinessMark value={song.myReadiness} />
                <span className="truncate">
                  {rehearsal
                    ? t.neededOn({ day: format.dayOf(rehearsal.startsAt) })
                    : show.name}
                </span>
              </span>
            }
          />
        </li>
      ))}
    </ul>
  )
}

function NextRehearsal({ home }: { home: HomeDto }) {
  const { quick: t } = useTexts("ai").assistant
  const format = useFormat()
  const next = home.shows
    .flatMap(({ space, nextRehearsals }) =>
      nextRehearsals.map((rehearsal) => ({ space, rehearsal }))
    )
    .sort((a, b) => a.rehearsal.startsAt.localeCompare(b.rehearsal.startsAt))[0]
  if (!next) return <p>{t.noRehearsal}</p>
  return (
    <div className="grid justify-items-start gap-3">
      <p>
        {t.rehearsal({
          when: format.when(next.rehearsal.startsAt, next.rehearsal.endsAt),
          place: next.rehearsal.location,
          show: next.space.name,
          bold: (words) => <strong className="font-semibold">{words}</strong>,
        })}
      </p>
      <Button
        variant="outline"
        size="sm"
        nativeButton={false}
        render={<Link to={`/app/shows/${next.space.id}/rehearsals`} />}
      >
        {t.openRehearsals}
      </Button>
    </div>
  )
}

function StillMissing({ space }: { space: SpaceDto }) {
  const { quick: t } = useTexts("ai").assistant
  const { data: songs } = useListSongsQuery(space.id)
  const { data: members } = useListSpaceMembersQuery(space.id)
  const isLoading = useTodosLoading(space)
  const todos = useTodos(space, songs ?? [], members ?? [])
  // To say that nothing is missing before that is known would be a promise.
  if (!songs || !members || isLoading) return null
  if (todos.length === 0) return <p>{t.nothingMissing({ show: space.name })}</p>
  return (
    <div className="grid justify-items-start gap-3">
      <ul className="grid list-disc gap-1 pl-5 marker:text-muted-foreground">
        {todos.map((todo) => (
          <li key={todo.key}>{todo.title}</li>
        ))}
      </ul>
      <Button
        variant="outline"
        size="sm"
        nativeButton={false}
        render={<Link to={`/app/shows/${space.id}/lineup`} />}
      >
        {t.openLineup}
      </Button>
    </div>
  )
}

function FindTime({ space }: { space: SpaceDto | undefined }) {
  const t = useTexts("ai")
  const words = t.assistant.quick
  if (!space?.canManage) {
    return (
      <div className="grid justify-items-start gap-3">
        <p>{words.findTimeForMember}</p>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link to="/app/me#free-time" />}
        >
          {words.updateFreeTime}
        </Button>
      </div>
    )
  }
  return (
    <div className="grid justify-items-start gap-3">
      <p>{words.findTime}</p>
      <Button
        variant="outline"
        size="sm"
        nativeButton={false}
        render={<Link to={`/app/shows/${space.id}/rehearsals/new`} />}
      >
        {t.common.planRehearsal}
      </Button>
    </div>
  )
}
