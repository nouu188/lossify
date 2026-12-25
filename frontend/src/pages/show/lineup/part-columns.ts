import type { SongDto } from "@/contracts/api"
import { distinctParts, normalizeText } from "@/contracts/logic"

/**
 * Column names for the lineup sheet: every part name used by a lineup song,
 * merged case- and accent-insensitively. Club order first, then A–Z.
 * `added` (club parts opened by hand) come before them, next to the songs, where the empty cells are in sight.
 */
export function partColumns(
  songs: Pick<SongDto, "parts">[],
  clubParts: string[],
  added: string[] = []
): string[] {
  const used = distinctParts(songs, clubParts)
  return [...added, ...used.filter((name) => !added.includes(name))]
}

/**
 * What a song has in one column: `present` = the song has this part at all;
 * `memberIds` = everyone on it (merged across duplicate-named parts).
 */
export function partFor(
  song: Pick<SongDto, "parts">,
  column: string
): { present: boolean; memberIds: string[] } {
  const key = normalizeText(column)
  const matches = song.parts.filter((p) => normalizeText(p.name) === key)
  if (matches.length === 0) return { present: false, memberIds: [] }
  return {
    present: true,
    memberIds: [...new Set(matches.flatMap((p) => p.memberIds))],
  }
}
