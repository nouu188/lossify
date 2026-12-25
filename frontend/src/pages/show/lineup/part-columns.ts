import type { SongDto, SongPart } from "@/contracts/api"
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
 * `parts` = all that stand there, because a song can have two of one name, or write it differently;
 * `memberIds` = everyone on them.
 */
export function partFor(
  song: Pick<SongDto, "parts">,
  column: string
): { present: boolean; parts: SongPart[]; memberIds: string[] } {
  const key = normalizeText(column)
  const parts = song.parts.filter((p) => normalizeText(p.name) === key)
  return {
    present: parts.length > 0,
    parts,
    memberIds: [...new Set(parts.flatMap((p) => p.memberIds))],
  }
}

/** The songs that make a column stand there, in the order of `songs`. None: it was only opened. */
export const usesOf = (songs: SongDto[], column: string) =>
  songs
    .map((song) => ({ song, ...partFor(song, column) }))
    .filter(({ present }) => present)

export type PartUse = ReturnType<typeof usesOf>[number]
