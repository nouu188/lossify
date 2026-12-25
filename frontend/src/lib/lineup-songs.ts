import type { LineupSection, SongDto } from "@/contracts/api"
import { lineupSongIds } from "@/contracts/logic"

/** The songs that count as work. An idea is none yet. */
export function lineupSongs(
  lineup: LineupSection[],
  songs: SongDto[]
): SongDto[] {
  const ids = new Set(lineupSongIds(lineup))
  return songs.filter((song) => ids.has(song.id))
}
