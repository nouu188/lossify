import type { SongDto, SongPart } from "@/contracts/api"
import { sameName } from "@/contracts/logic"

/** People on a part of a song. */
export interface PartOfSong {
  song: SongDto
  part: SongPart
}

export interface Takeover {
  memberId: string
  songs: { song: SongDto; parts: string[] }[]
}

/** Who is on these parts, each person once with everything that is theirs. */
export function takeovers(places: PartOfSong[]): Takeover[] {
  const people = new Map<string, Takeover>()
  for (const { song, part } of places)
    for (const memberId of part.memberIds) {
      const person = people.get(memberId) ?? { memberId, songs: [] }
      people.set(memberId, person)
      const known = person.songs.find((s) => s.song.id === song.id)
      if (known) known.parts.push(part.name)
      else person.songs.push({ song, parts: [part.name] })
    }
  return [...people.values()]
}

/** The parts of these songs with only the people who were not on them `before`. */
export const newOnParts = (
  songIds: string[],
  before: SongDto[],
  now: SongDto[]
): PartOfSong[] =>
  songIds.flatMap((id) => {
    const song = now.find((s) => s.id === id)
    const old = before.find((s) => s.id === id)?.parts ?? []
    return (
      song?.parts.map((part) => {
        const were =
          old.find((p) => sameName(p.name, part.name))?.memberIds ?? []
        return {
          song,
          part: {
            ...part,
            memberIds: part.memberIds.filter((m) => !were.includes(m)),
          },
        }
      }) ?? []
    )
  })
