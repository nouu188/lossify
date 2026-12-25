import type {
  HomeDto,
  HomeSongDto,
  RehearsalDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { readinessRank } from "@/lib/readiness"

export interface SongToPractise {
  song: HomeSongDto
  show: SpaceSummaryDto
  /** The first rehearsal the song is needed for. */
  rehearsal: RehearsalDto | undefined
}

/** The caller's songs that are not ready: soonest needed first, then the least ready. */
export function songsToPractise(home: HomeDto): SongToPractise[] {
  const needed = ({ rehearsal, show }: SongToPractise) =>
    rehearsal?.startsAt ?? show.eventAt
  return home.shows
    .flatMap(({ space, songs, nextRehearsals }) =>
      songs
        .filter((song) => song.myReadiness !== "ready")
        .map((song) => ({
          song,
          show: space,
          rehearsal: nextRehearsals.find(
            (r) => r.fullCast || r.songIds.includes(song.songId)
          ),
        }))
    )
    .sort(
      (a, b) =>
        needed(a).localeCompare(needed(b)) ||
        readinessRank(a.song.myReadiness) - readinessRank(b.song.myReadiness)
    )
}
