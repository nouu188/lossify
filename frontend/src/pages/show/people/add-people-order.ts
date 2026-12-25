import type { SongPart, SpaceSummaryDto } from "@/contracts/api"
import { byName, canPlayPart, normalizeText } from "@/contracts/logic"

export interface PickableMember {
  name: string
  status: "invited" | "active"
  capabilities: string[]
}

export interface CandidateGroups<T> {
  /** Just came into the club: most likely the ones somebody is waiting for. */
  newcomers: T[]
  /** Can play a part that nobody is on yet. */
  needed: T[]
  others: T[]
  /** Added by email and not joined yet, so the name is only a guess. */
  invited: T[]
}

/** Parts in these songs that nobody is on, each name once. */
export function missingParts(songs: { parts: SongPart[] }[]): string[] {
  const open = songs
    .flatMap((s) => s.parts)
    .filter((p) => p.memberIds.length === 0)
  return [...new Map(open.map((p) => [normalizeText(p.name), p.name])).values()]
}

/** People to add: newcomers first, then those who can fill a missing part, invited people last, by name in each group. */
export function groupAddCandidates<T extends PickableMember>(
  members: readonly T[],
  missing: string[] = [],
  isNew: (member: T) => boolean = () => false
): CandidateGroups<T> {
  const groups: CandidateGroups<T> = {
    newcomers: [],
    needed: [],
    others: [],
    invited: [],
  }
  for (const m of [...members].sort(byName)) {
    if (m.status === "invited") groups.invited.push(m)
    else if (isNew(m)) groups.newcomers.push(m)
    else if (missing.some((part) => canPlayPart(m.capabilities, part)))
      groups.needed.push(m)
    else groups.others.push(m)
  }
  return groups
}

/** The shows whose people most likely come along: the latest others with somebody in them. */
export const latestOthers = (
  shows: SpaceSummaryDto[],
  spaceId: string,
  max = 3
): SpaceSummaryDto[] =>
  shows
    .filter((show) => show.id !== spaceId && show.memberCount > 0)
    .sort((a, b) => Date.parse(b.eventAt) - Date.parse(a.eventAt))
    .slice(0, max)

/** "khoa nguyễn", typed in a search field, as a name in a message: "Khoa Nguyễn". */
export const asName = (typed: string) =>
  typed
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toLocaleUpperCase("vi") + word.slice(1))
    .join(" ")
