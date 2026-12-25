import { SongRow } from "@/components/shared/song-row"
import { ReadinessMark } from "@/components/shared/readiness"
import type { HomeShowDto, HomeSongDto, RehearsalDto } from "@/contracts/api"
import { readinessRank } from "@/lib/readiness"
import { PlayMark } from "@/pages/home/between-shows"
import { useTexts } from "@/texts"

/** The caller's songs. Those in the next rehearsal come first, least ready on top. */
export function MySongs({
  shows,
  rehearsal,
}: {
  shows: HomeShowDto[]
  rehearsal: RehearsalDto | undefined
}) {
  const words = useTexts().home.songs
  const inRehearsal = (home: HomeShowDto, song: HomeSongDto) =>
    rehearsal !== undefined &&
    home.space.id === rehearsal.spaceId &&
    (rehearsal.fullCast || rehearsal.songIds.includes(song.songId))

  const all = shows.flatMap((home) =>
    home.songs.map((song) => ({ home, song }))
  )
  const first = all
    .filter(({ home, song }) => inRehearsal(home, song))
    .sort(
      (a, b) =>
        readinessRank(a.song.myReadiness) - readinessRank(b.song.myReadiness)
    )
  const rest = all.filter(({ home, song }) => !inRehearsal(home, song))
  const severalShows = shows.length > 1

  if (all.length === 0) {
    return (
      <section>
        <h2 className="font-poster text-section">{words.title}</h2>
        <p className="mt-2 max-w-prose text-muted-foreground">
          {words.none({ inCharge: shows.some((s) => s.space.canManage) })}
        </p>
      </section>
    )
  }

  const list = (items: typeof all) => (
    <ul className="-mx-2">
      {items.map(({ home, song }) => (
        <li key={song.songId} className="rounded-lg px-2 hover:bg-muted">
          <SongRow
            to={`/app/shows/${home.space.id}/songs/${song.songId}`}
            cover={song.cover}
            title={song.title}
            tone={song.tone}
            toneChange={song.toneChange}
            detail={
              <span className="flex items-center gap-2">
                <ReadinessMark value={song.myReadiness} />
                <span className="truncate">
                  {song.myParts.join(", ")}
                  {severalShows && `, ${home.space.name}`}
                </span>
              </span>
            }
            trailing={<PlayMark on={song.recordingUrl !== null} />}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <section className="space-y-8">
      {first.length > 0 && (
        <div>
          <h2 className="mb-2 font-poster text-section">
            {words.forRehearsal}
          </h2>
          {list(first)}
        </div>
      )}
      {rest.length > 0 && (
        <div>
          <h2 className="mb-2 font-poster text-section">
            {first.length > 0 ? words.others : words.title}
          </h2>
          {list(rest)}
        </div>
      )}
    </section>
  )
}
