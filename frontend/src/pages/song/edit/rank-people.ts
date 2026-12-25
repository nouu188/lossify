import type { MemberDto, SongPart, SpaceMemberDto } from "@/contracts/api"
import { byName, canPlayPart, isVoicePart, sameName } from "@/contracts/logic"

type Parts = Pick<SongPart, "name" | "memberIds">[]
type Player = Pick<SpaceMemberDto, "memberId" | "name" | "capabilities">

export interface RankedPerson {
  memberId: string
  name: string
  canPlay: boolean
  /** How many of the show's songs this person is on. */
  songs: number
  /** Other parts they already have in this song. */
  alsoOn: string[]
}

/**
 * Who to ask first for a part: people who can play it and are not in this song yet, then those who are, then
 * everybody else. Inside each group those on the fewest songs come first, then the alphabet.
 */
export function rankPeople({
  members,
  part,
  songParts,
  songs,
}: {
  members: Player[]
  part: string
  /** The parts of the song this is about. */
  songParts: Parts
  /** The songs that count as work: the show's lineup. */
  songs: { parts: Parts }[]
}): RankedPerson[] {
  const others = songParts.filter((p) => !sameName(p.name, part))
  const isOn = (parts: Parts, id: string) =>
    parts.some((p) => p.memberIds.includes(id))
  const group = (person: RankedPerson) =>
    person.canPlay ? (person.alsoOn.length === 0 ? 0 : 1) : 2
  return members
    .map((member) => ({
      memberId: member.memberId,
      name: member.name,
      canPlay: canPlayPart(member.capabilities, part),
      songs: songs.filter((s) => isOn(s.parts, member.memberId)).length,
      alsoOn: others
        .filter((p) => p.memberIds.includes(member.memberId))
        .map((p) => p.name),
    }))
    .sort((a, b) => group(a) - group(b) || a.songs - b.songs || byName(a, b))
}

export interface PeopleGroup {
  /** Its heading is in `song.cast.groups`. */
  kind: "onPart" | "canPlay" | "inSong" | "others"
  people: RankedPerson[]
}

/** The ranked people under headings, those already on the part first. Empty groups are left out. */
export function groupPeople(
  ranked: RankedPerson[],
  onPart: string[]
): PeopleGroup[] {
  const free = ranked.filter((p) => !onPart.includes(p.memberId))
  const groups: PeopleGroup[] = [
    {
      kind: "onPart",
      people: ranked.filter((p) => onPart.includes(p.memberId)),
    },
    {
      kind: "canPlay",
      people: free.filter((p) => p.canPlay && p.alsoOn.length === 0),
    },
    {
      kind: "inSong",
      people: free.filter((p) => p.canPlay && p.alsoOn.length > 0),
    },
    { kind: "others", people: free.filter((p) => !p.canPlay) },
  ]
  return groups.filter((group) => group.people.length > 0)
}

/**
 * For a stretch of the recording: those on it, then who is in the song, singers first, then the rest of the show. Nobody has
 * to be able to play a verse.
 */
export function groupForStretch(
  members: Player[],
  songParts: Parts,
  onStretch: string[]
): PeopleGroup[] {
  const sings = (person: RankedPerson) => person.alsoOn.some(isVoicePart)
  const people = rankPeople({ members, part: "", songParts, songs: [] }).sort(
    (a, b) => Number(sings(b)) - Number(sings(a)) || byName(a, b)
  )
  const isOn = (p: RankedPerson) => onStretch.includes(p.memberId)
  const groups: PeopleGroup[] = [
    { kind: "onPart", people: people.filter(isOn) },
    {
      kind: "inSong",
      people: people.filter((p) => !isOn(p) && p.alsoOn.length > 0),
    },
    {
      kind: "others",
      people: people.filter((p) => !isOn(p) && p.alsoOn.length === 0),
    },
  ]
  return groups.filter((group) => group.people.length > 0)
}

/** The people to offer first for a part: they can play it and are not in the song yet. */
export const suggestPeople = (
  about: Parameters<typeof rankPeople>[0],
  max = 3
): RankedPerson[] => {
  const inSong = about.songParts.flatMap((p) => p.memberIds)
  return rankPeople(about)
    .filter((p) => p.canPlay && !inSong.includes(p.memberId))
    .slice(0, max)
}

/** People in the club who can play a part, for when nobody in the show can. `known`: who is in the show or was just now. */
export function clubPlayers(
  clubMembers: MemberDto[],
  known: string[],
  part: string
): MemberDto[] {
  return clubMembers
    .filter(
      (m) =>
        m.status === "active" &&
        canPlayPart(m.capabilities, part) &&
        !known.includes(m.id)
    )
    .sort(byName)
}
