import { Play } from "lucide-react"
import { Link } from "react-router-dom"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { InkPoster } from "@/components/shared/ink-poster"
import { SongRow } from "@/components/shared/song-row"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { SpaceSummaryDto } from "@/contracts/api"
import { lineupSongIds, partsOfMember } from "@/contracts/logic"
import { useFocusAgain } from "@/hooks/use-focus-again"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useCameFrom } from "@/hooks/use-way-back"
import { usePicturesShortcut } from "@/pages/show/pictures/use-pictures-shortcut"
import { useTexts } from "@/texts"

/** The poster between two shows: the last one, for as long as nothing else is ahead. */
export function LastShow({ show }: { show: SpaceSummaryDto }) {
  const t = useTexts()
  const format = useFormat()
  const now = useNow()
  const pictures = usePicturesShortcut(show.id)
  const from = useCameFrom()
  const { button, onLeave } = useFocusAgain("sort")
  return (
    <InkPoster
      cover={show.cover}
      className="md:rounded-cover"
      footer={
        // The next show is the thing to do. This only looks back.
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ink-outline"
            nativeButton={false}
            render={<Link to={`/app/shows/${show.id}`} />}
          >
            {t.common.openShow}
          </Button>
          {pictures && (
            <Button
              ref={button}
              variant="ink-outline"
              nativeButton={false}
              render={
                <Link
                  to={`/app/shows/${show.id}/pictures${pictures === "sort" ? "/sort" : ""}`}
                  state={from}
                  onClick={onLeave}
                />
              }
            >
              {pictures === "sort" ? t.home.last.sort : t.home.last.pictures}
            </Button>
          )}
        </div>
      }
    >
      <h1>
        <span className="block text-base font-semibold md:text-lg">
          {t.home.last.title({ days: format.daysUntil(show.eventAt, now) })}
        </span>
        <span className="mt-1 block font-poster text-poster">{show.name}</span>
      </h1>
      <p className="mt-2 md:text-lg">
        {format.fullDate(show.eventAt)}
        {show.venue && `, ${show.venue}`}
      </p>
      {show.lineupCount > 0 && (
        <p className="md:text-lg">
          {t.home.last.songs({
            songs: show.lineupCount,
            mine: show.mySongCount,
          })}
        </p>
      )}
    </InkPoster>
  )
}

/** What can be done until the next show, and the reader's songs of the last one. */
export function BetweenShows({
  last,
  hasFreeTime,
}: {
  last: SpaceSummaryDto
  hasFreeTime: boolean
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 max-md:px-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <WhatIsNext hasFreeTime={hasFreeTime} />
      {last.mySongCount > 0 && <SongsOf show={last} />}
    </div>
  )
}

function WhatIsNext({ hasFreeTime }: { hasFreeTime: boolean }) {
  const t = useTexts()
  const words = t.home.whatsNext
  const { isClubAdmin } = useSession()
  return (
    <section>
      <h2 className="font-poster text-section">{words.title}</h2>
      <p className="mt-2 max-w-prose text-pretty">
        {isClubAdmin ? words.forAdmin : words.forMember}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {isClubAdmin && (
          <Button nativeButton={false} render={<Link to="/app/shows?new=1" />}>
            {t.common.newShow}
          </Button>
        )}
        <SayMine hasFreeTime={hasFreeTime} />
      </div>
    </section>
  )
}

/** Whoever picks people for the next show looks at both. Asked for only while one of them is missing. */
export function SayMine({ hasFreeTime }: { hasFreeTime: boolean }) {
  const t = useTexts()
  const { membership, isClubAdmin } = useSession()
  const hasParts = membership !== null && membership.capabilities.length > 0
  if (hasFreeTime && hasParts) return null
  return (
    <Button
      variant={isClubAdmin ? "outline" : "default"}
      nativeButton={false}
      render={<Link to={hasParts ? "/app/me#free-time" : "/app/me#parts"} />}
    >
      {hasParts ? t.common.markFreeTime : t.needs.noParts.action}
    </Button>
  )
}

/** In running order. Their pages still have the recording and the key. */
function SongsOf({ show }: { show: SpaceSummaryDto }) {
  const t = useTexts()
  const { memberId } = useSession()
  const { data: songs } = useListSongsQuery(show.id)
  const { data: space } = useGetSpaceQuery(show.id)
  const mine = lineupSongIds(space?.lineup ?? []).flatMap((id) => {
    const song = songs?.find((s) => s.id === id)
    const parts = song ? partsOfMember(song.parts, memberId ?? "") : []
    return song && parts.length > 0 ? [{ song, parts }] : []
  })
  return (
    <section>
      <h2 className="mb-2 font-poster text-section">{t.home.last.yourSongs}</h2>
      {mine.length === 0 && (
        <Skeleton style={{ height: `${show.mySongCount * 4.25}rem` }} />
      )}
      <ul className="-mx-2">
        {mine.map(({ song, parts }) => (
          <li key={song.id} className="rounded-lg px-2 hover:bg-muted">
            <SongRow
              to={`/app/shows/${show.id}/songs/${song.id}`}
              cover={song.cover}
              title={song.title}
              tone={song.tone ?? undefined}
              toneChange={song.toneChange}
              detail={parts.join(", ")}
              trailing={<PlayMark on={song.recordingUrl !== null} />}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The song has a recording to play. Its place stays, so that the keys stand in one column. */
export const PlayMark = ({ on }: { on: boolean }) =>
  on ? (
    <Play
      className="pointer-events-none ml-2 size-5 fill-current"
      aria-hidden="true"
    />
  ) : (
    <span className="ml-2 w-5" />
  )
