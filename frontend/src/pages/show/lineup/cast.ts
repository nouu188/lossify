import type { SongDto, SongPart } from "@/contracts/api"
import { needsPeople, partsOfMember, peopleOnSong } from "@/contracts/logic"
import type { TextsOf } from "@/texts/packs"

/** Parts nobody is on yet. */
export const openParts = (parts: SongPart[]): string[] =>
  parts.filter((p) => p.memberIds.length === 0).map((p) => p.name)

/** "You: Vocals, Rap" when the caller is on the song, else the names of the cast. */
export function castLine(
  { lineup }: TextsOf<"show">,
  song: Pick<SongDto, "parts">,
  meId: string | null,
  nameOf: (id: string) => string | undefined
): string {
  const mine = meId ? partsOfMember(song.parts, meId) : []
  if (mine.length > 0) return lineup.you({ parts: mine })
  return peopleOnSong(song.parts)
    .map(nameOf)
    .filter((name) => name !== undefined)
    .join(", ")
}

/**
 * The songs that need people, in running order. With `first` it starts there and goes around, so that nothing is
 * left out; a song that needs nobody is then the only one.
 */
export function songsToCast(
  lineup: Pick<SongDto, "id" | "parts">[],
  first?: string
): string[] {
  const ids = lineup.filter((s) => needsPeople(s.parts)).map((s) => s.id)
  if (first === undefined) return ids
  const start = ids.indexOf(first)
  return start === -1 ? [first] : [...ids.slice(start), ...ids.slice(0, start)]
}
