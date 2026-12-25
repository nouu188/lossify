import { MapPin, Radio } from "lucide-react"
import { Link } from "react-router-dom"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useSession } from "@/app/session/use-session"
import { InkPoster } from "@/components/shared/ink-poster"
import { OwnWish } from "@/components/shared/own-wish"
import { RehearsalReply } from "@/components/shared/rehearsal-reply"
import { Button } from "@/components/ui/button"
import type {
  ClubOverviewDto,
  HomeShowDto,
  OverviewRehearsalDto,
  RehearsalDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { callWindows, HOUR, MINUTE } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { rehearsalAnswers } from "@/lib/answer-summary"
import type { Formatter } from "@/lib/format"
import { newsText } from "@/lib/rehearsal-move"
import { isOn } from "@/lib/rehearsal-now"
import { myFact } from "@/pages/shows/show-facts"
import { useTexts, type Texts } from "@/texts"

const POSTER = "md:rounded-cover"
const TITLE = "font-poster text-poster"

/** Today the clock counts: shortly after midnight "tomorrow" may be in ten minutes. */
const SOON = 6 * HOUR

function startWords(
  { home: { rehearsal: words } }: Texts,
  rehearsal: RehearsalDto,
  now: number,
  format: Formatter
): string {
  const { startsAt } = rehearsal
  const left = Date.parse(startsAt) - now
  if (left <= 0) return words.now
  if (isOn(rehearsal, now)) return words.startsIn(Math.ceil(left / MINUTE))
  const ahead = left < SOON ? format.ago(startsAt, now) : null
  return ahead
    ? words.soon({ ahead })
    : words.next({ days: format.daysUntil(startsAt, now) })
}

/** The next rehearsal, with a one-tap answer. */
export function NextRehearsal({
  home,
  rehearsal,
  running,
}: {
  home: HomeShowDto
  rehearsal: RehearsalDto
  /** The answers to it, while it is on and the reader runs the show. */
  running?: OverviewRehearsalDto
}) {
  const t = useTexts()
  const format = useFormat()
  const now = useNow()
  const { memberId } = useSession()
  const me = memberId ?? ""
  // Which songs the reader is on is here already. So the line about their time stands there from the start, and all
  // songs, also those outside the setlist, only confirm it.
  const own = home.songs.map((s) => ({
    id: s.songId,
    parts: [{ id: "own", name: "", memberIds: [me] }],
  }))
  const { data: songs = own } = useListSongsQuery(home.space.id)

  const start = Date.parse(rehearsal.startsAt)
  const end = Date.parse(rehearsal.endsAt)
  const window = callWindows(
    { ...rehearsal, start, end },
    Object.fromEntries(songs.map((s) => [s.id, s.parts]))
  )[me]
  const partOfIt =
    songs.length > 0 && window && (window.start > start || window.end < end)
  const words = t.home.rehearsal
  const day = format.dayOf(rehearsal.startsAt)
  const news = newsText(t, rehearsal, now, format)
  const mine = rehearsal.fullCast
    ? home.songs
    : home.songs.filter((s) => rehearsal.songIds.includes(s.songId))
  const show = (
    <Link
      to={`/app/shows/${home.space.id}/rehearsals`}
      className="hover:underline"
    >
      {home.space.name}
    </Link>
  )

  return (
    <InkPoster
      cover={home.space.cover}
      className={POSTER}
      footer={
        <div className="grid gap-4">
          {running && (
            <Button
              variant="ink"
              className="justify-self-start"
              nativeButton={false}
              render={
                <Link
                  to={`/app/shows/${home.space.id}/rehearsals?answers=${running.id}`}
                />
              }
            >
              {t.needs.running.action}
            </Button>
          )}
          <div className="grid gap-1">
            <RehearsalReply key={rehearsal.id} rehearsal={rehearsal} onInk />
            <OwnWish rehearsal={rehearsal} onInk />
          </div>
        </div>
      }
    >
      <h1>
        <span className="block text-base font-semibold md:text-lg">
          {startWords(t, rehearsal, now, format)}
        </span>
        <time dateTime={rehearsal.startsAt} className={`${TITLE} mt-1 block`}>
          {words.title({ day, time: format.time(rehearsal.startsAt) })}
        </time>
      </h1>
      <div className="mt-2 grid gap-0.5 md:text-lg">
        <p className="font-semibold">
          {rehearsal.fullCast ? words.wholeCast({ show }) : show}
        </p>
        <p>{words.until({ day, time: format.time(rehearsal.endsAt) })}</p>
        {rehearsal.location && (
          <p className="flex items-center gap-1.5">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />{" "}
            {rehearsal.location}
          </p>
        )}
        {running && (
          <p className="font-semibold">{rehearsalAnswers(t, running)}</p>
        )}
        {news && <p className="font-semibold text-pretty">{news}</p>}
        {rehearsal.again?.state === "open" && (
          <p className="font-semibold">{t.shared.poll.presentShort}</p>
        )}
        {partOfIt && mine.length > 0 && (
          <p>
            {words.yourSongs({
              songs: mine.length,
              time: (
                <span className="whitespace-nowrap">
                  {format.timeRange(
                    new Date(window.start).toISOString(),
                    new Date(window.end).toISOString()
                  )}
                </span>
              ),
            })}
          </p>
        )}
      </div>
    </InkPoster>
  )
}

/**
 * The next show, when no rehearsal needs the reader before it. That is no reason to say that none is booked: whoever runs
 * the show reads which one it is.
 */
export function NextShow({
  show,
  overview,
}: {
  show: SpaceSummaryDto
  overview?: ClubOverviewDto
}) {
  const t = useTexts()
  const format = useFormat()
  const now = useNow()
  const days = format.daysUntil(show.eventAt, now)
  return (
    <InkPoster
      cover={show.cover}
      className={POSTER}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ink"
            nativeButton={false}
            render={<Link to={`/app/shows/${show.id}`} />}
          >
            {t.common.openShow}
          </Button>
          <Button
            variant="ink-outline"
            nativeButton={false}
            render={<Link to={`/app/shows/${show.id}/stage`} />}
          >
            <Radio data-icon="inline-start" aria-hidden="true" />{" "}
            {t.common.pages.stage}
          </Button>
        </div>
      }
    >
      <h1>
        <span className="block text-base font-semibold md:text-lg">
          {days === 0 ? t.home.show.today : t.home.show.next({ days })}
        </span>
        <span className={`${TITLE} mt-1 block`}>{show.name}</span>
      </h1>
      <p className="mt-2 md:text-lg">
        {format.day(show.eventAt)}, {format.time(show.eventAt)}
        {show.venue && `, ${show.venue}`}
      </p>
      <p className="md:text-lg">
        {days !== 0 && show.myRole
          ? rehearsalFact(t, show, overview, now, format)
          : `${myFact(t, show)}.`}
      </p>
    </InkPoster>
  )
}

/** The reader's songs and rehearsals. Only whoever runs the show hears about rehearsals that do not call them. */
function rehearsalFact(
  { home: { show: words } }: Texts,
  { id, mySongCount: songs }: SpaceSummaryDto,
  overview: ClubOverviewDto | undefined,
  now: number,
  format: Formatter
): string {
  const managed = overview?.shows.find(({ space }) => space.id === id)
  if (!managed) return words.noRehearsalForYou({ songs })
  const booked = managed.rehearsals.find((r) => Date.parse(r.endsAt) > now)
  return booked
    ? words.rehearsalForOthers({
        songs,
        day: format.dayOf(booked.startsAt),
        time: format.time(booked.startsAt),
      })
    : words.noRehearsal({ songs })
}
