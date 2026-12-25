import type { RehearsalDto, SpaceMemberDto } from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import { inLineup, type PersonSong } from "@/pages/show/people/people-model"
import { freeDays } from "@/pages/show/people/person-summary"

/** What can still be open about somebody in a show, in the order of the chips. The key is `?only=` in the address. */
export const OPEN_THINGS = ["answer", "songs", "free", "parts"] as const
export type OpenThing = (typeof OPEN_THINGS)[number]

const owesAnswer = (memberId: string, rehearsal: RehearsalDto) =>
  rehearsal.calledMemberIds.includes(memberId) &&
  !rehearsal.replies.some((r) => r.memberId === memberId)

/** The next rehearsal that waits for an answer: the one Home asks about too. Later ones have time. */
export const nextToAnswer = (rehearsals: RehearsalDto[], now: number) =>
  rehearsals
    .filter(
      (r) =>
        Date.parse(r.startsAt) > now &&
        r.calledMemberIds.some((id) => owesAnswer(id, r))
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .at(0)

/** What is open about one person. Nothing is said about what is not known yet. */
export function openAbout(
  { memberId, capabilities }: Pick<SpaceMemberDto, "memberId" | "capabilities">,
  known: {
    songsOf: Map<string, PersonSong[]> | null
    /** See `nextToAnswer`. */
    toAnswer: RehearsalDto | undefined
    slotsByMember: Map<string, Interval[]> | null
  },
  now: number,
  timeZone: string
): OpenThing[] {
  const { songsOf, toAnswer, slotsByMember } = known
  const songs = songsOf && inLineup(songsOf.get(memberId) ?? []).length
  const open: Record<OpenThing, boolean> = {
    answer: toAnswer !== undefined && owesAnswer(memberId, toAnswer),
    songs: songs === 0,
    // As their row says it. The to-do list names only people on a song: they are what a rehearsal waits for.
    free:
      slotsByMember !== null &&
      freeDays(slotsByMember.get(memberId) ?? [], now, timeZone).length === 0,
    parts: capabilities.length === 0,
  }
  return OPEN_THINGS.filter((thing) => open[thing])
}
