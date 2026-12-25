import type {
  RestoreSpaceMemberResultDto,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import type { PersonSong } from "@/pages/show/people/people-model"
import type { PartOfSong } from "@/pages/show/takeovers"
import type { TextsOf } from "@/texts/packs"

/** One part of one song that somebody is on. */
export interface Place extends PartOfSong {
  /** Who stays on it without them. */
  staying: string[]
  /** The song is still an idea, so nobody has to take over. */
  isIdea: boolean
}

/** Everything a person is on, in the order of their songs. */
export const placesOf = (memberId: string, songs: PersonSong[]): Place[] =>
  songs.flatMap(({ song, number }) =>
    song.parts
      .filter((part) => part.memberIds.includes(memberId))
      .map((part) => ({
        song,
        part,
        staying: part.memberIds.filter((id) => id !== memberId),
        isIdea: number === undefined,
      }))
  )

/**
 * The same places in the songs of now. A song or a part that is gone meanwhile needs nobody. A list of songs that was on
 * its way during the removal still has the person on their parts, so only people of the show count.
 */
export const placesNow = (
  places: Place[],
  songs: SongDto[],
  members: Pick<SpaceMemberDto, "memberId">[]
): PartOfSong[] =>
  places.flatMap((place) => {
    const song = songs.find((s) => s.id === place.song.id)
    const part = song?.parts.find((p) => sameName(p.name, place.part.name))
    if (!song || !part) return []
    const memberIds = part.memberIds.filter((id) =>
      members.some((m) => m.memberId === id)
    )
    return [{ song, part: { ...part, memberIds } }]
  })

export const isOpen = ({ part }: PartOfSong) => part.memberIds.length === 0

/** What Undo brought back, and what it could not. */
export function backText(
  { people: { remove }, gear }: TextsOf<"show">,
  name: string,
  showName: string,
  {
    skippedSongs,
    skippedRehearsals,
    skippedThings,
  }: RestoreSpaceMemberResultDto
): { title: string; description?: string } {
  const missed = skippedSongs + skippedRehearsals
  if (missed + skippedThings === 0)
    return { title: remove.back({ name, show: showName }) }
  const why = [
    missed > 0 &&
      remove.partlyBackWhy({
        name,
        songs: skippedSongs,
        rehearsals: skippedRehearsals,
      }),
    skippedThings > 0 && gear.notBack({ name, things: skippedThings }),
  ]
  return {
    title: remove.partlyBack({ name }),
    description: why.filter(Boolean).join(" "),
  }
}
