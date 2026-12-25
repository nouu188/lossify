import type { GearThingDto, SongPart, SpaceMemberDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { byName, canPlayPart, normalizeText } from "@/contracts/logic"

type Songs = { parts: Pick<SongPart, "name" | "memberIds">[] }[]
type Person = Pick<SpaceMemberDto, "memberId" | "name" | "capabilities">

const OFFERED = 3

/** How many things each person is down for. What they can't bring does not count. */
export function carriedBy(things: GearThingDto[]): Map<string, number> {
  const carried = new Map<string, number>()
  for (const { memberId, answer } of things.flatMap((t) => t.bringers))
    if (answer !== "no") carried.set(memberId, (carried.get(memberId) ?? 0) + 1)
  return carried
}

/** In how many songs of the setlist each person plays it. */
function songsWith(name: string, songs: Songs): Map<string, number> {
  const words = normalizeText(name)
  const played = new Map<string, number>()
  for (const { parts } of songs)
    for (const id of new Set(
      parts
        .filter((part) => normalizeText(part.name) === words)
        .flatMap((part) => part.memberIds)
    ))
      played.set(id, (played.get(id) ?? 0) + 1)
  return played
}

/**
 * Who to offer for an instrument, all of them: first whoever plays it in the setlist, then who can play it. Among these
 * who carries the fewest things, then who has it in the most songs. Never who has said no. For other things nobody: the
 * app does not know who owns an amp.
 */
export function rankBringers(
  thing: GearThingDto,
  {
    members,
    songs,
    carried,
  }: { members: Person[]; songs: Songs; carried: Map<string, number> }
): string[] {
  if (!thing.setlist) return []
  const played = songsWith(thing.name, songs)
  const songsOf = (p: Person) => played.get(p.memberId) ?? 0
  const carries = (p: Person) => carried.get(p.memberId) ?? 0
  return members
    .filter(
      (p) =>
        !thing.bringers.some((b) => b.memberId === p.memberId) &&
        (songsOf(p) > 0 || canPlayPart(p.capabilities, thing.name))
    )
    .sort(
      (a, b) =>
        Number(songsOf(b) > 0) - Number(songsOf(a) > 0) ||
        carries(a) - carries(b) ||
        songsOf(b) - songsOf(a) ||
        byName(a, b)
    )
    .map((p) => p.memberId)
}

export const offered = (ranked: string[]): string[] => ranked.slice(0, OFFERED)

/** They mostly stand at the venue, so nobody is chosen for them. */
const MOSTLY_THERE = /(^| )(trong|drums?|piano)( |$)/

/** Nobody has decided anything about it, and one tap can: an instrument that somebody plays. */
export const canChooseByPlayers = (
  thing: GearThingDto,
  songs: Songs,
  members: Person[]
): boolean => playersOf(thing, songs, members, new Map()).length > 0

function playersOf(
  thing: GearThingDto,
  songs: Songs,
  members: Person[],
  carried: Map<string, number>
): Person[] {
  if (
    !thing.setlist ||
    !thing.isOpen ||
    thing.bringers.length > 0 ||
    MOSTLY_THERE.test(normalizeText(thing.name))
  )
    return []
  const played = songsWith(thing.name, songs)
  return members
    .filter((p) => played.has(p.memberId))
    .sort(
      (a, b) =>
        played.get(b.memberId)! - played.get(a.memberId)! ||
        (carried.get(a.memberId) ?? 0) - (carried.get(b.memberId) ?? 0) ||
        byName(a, b)
    )
}

/**
 * For every instrument that nobody has decided about: those who have it in the most songs, as many as play it at once.
 * Whoever got something further up comes later among equals.
 */
export function chooseByPlayers(
  things: GearThingDto[],
  songs: Songs,
  members: Person[]
): { thing: GearThingDto; memberIds: string[] }[] {
  const carried = carriedBy(things)
  return things.flatMap((thing) => {
    const memberIds = playersOf(thing, songs, members, carried)
      .slice(
        0,
        Math.min(thing.setlist?.together?.players ?? 1, LIMITS.peoplePerThing)
      )
      .map((p) => p.memberId)
    for (const id of memberIds) carried.set(id, (carried.get(id) ?? 0) + 1)
    return memberIds.length > 0 ? [{ thing, memberIds }] : []
  })
}
