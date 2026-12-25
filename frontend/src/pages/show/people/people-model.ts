import type { LineupSection, SongDto, SpaceMemberDto } from "@/contracts/api"
import {
  lineupNumbers,
  normalizeText,
  partsOfMember,
  peopleOnSong,
} from "@/contracts/logic"

export interface PersonSong {
  song: SongDto
  /** The parts this person has in it. */
  parts: string[]
  /** Place in the running order. Missing while the song is still an idea. */
  number?: number
}

/** Everyone's songs in this show: the lineup in running order, then the ideas. */
export function songsByPerson(
  songs: SongDto[],
  lineup: LineupSection[]
): Map<string, PersonSong[]> {
  const numbers = lineupNumbers(lineup)
  const place = (song: SongDto) => numbers[song.id] ?? Number.MAX_SAFE_INTEGER
  const result = new Map<string, PersonSong[]>()
  for (const song of [...songs].sort((a, b) => place(a) - place(b))) {
    for (const memberId of peopleOnSong(song.parts)) {
      const entry = {
        song,
        parts: partsOfMember(song.parts, memberId),
        number: numbers[song.id],
      }
      result.set(memberId, [...(result.get(memberId) ?? []), entry])
    }
  }
  return result
}

/** What counts as somebody's work: an idea is none yet. */
export const inLineup = (songs: PersonSong[]) =>
  songs.filter((s) => s.number !== undefined)
export const inIdeas = (songs: PersonSong[]) =>
  songs.filter((s) => s.number === undefined)

type Player = Pick<SpaceMemberDto, "name" | "capabilities">

const plays = (person: Player, part: string) =>
  person.capabilities.some((c) => normalizeText(c) === normalizeText(part))

/** What the people here can play, in the club's order, with how many can. Parts nobody plays are left out. */
export function playedParts(
  people: Player[],
  clubParts: string[]
): { name: string; count: number }[] {
  const known = new Set(clubParts.map(normalizeText))
  const others = people
    .flatMap((p) => p.capabilities)
    .filter((c) => !known.has(normalizeText(c)))
  const names = new Map(
    [...clubParts, ...others].map((name) => [normalizeText(name), name])
  )
  return [...names.values()]
    .map((name) => ({
      name,
      count: people.filter((p) => plays(p, name)).length,
    }))
    .filter((part) => part.count > 0)
}

/** People whose name or parts contain the words typed. The whole name of a part means that part and no longer one. */
export function findPeople<T extends Player>(people: T[], search: string): T[] {
  const needle = normalizeText(search)
  const isPart = people.some((person) => plays(person, search))
  return people.filter(
    (person) =>
      normalizeText(person.name).includes(needle) ||
      (isPart
        ? plays(person, search)
        : person.capabilities.some((c) => normalizeText(c).includes(needle)))
  )
}
