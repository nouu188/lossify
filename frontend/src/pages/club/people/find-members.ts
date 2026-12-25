import type {
  ListedMemberDto,
  PersonRefDto,
  SpaceSummaryDto,
} from "@/contracts/api"
import { normalizeText } from "@/contracts/logic"
import type { TextsOf } from "@/texts/packs"

/** What the list can be narrowed to, in the order of the chips. In the address as ?only= */
export const WHO = ["no-show", "no-song", "invited", "no-parts"] as const
export type Who = (typeof WHO)[number]

export const isWho = (value: string | undefined): value is Who =>
  (WHO as readonly (string | undefined)[]).includes(value)

/** Who looks at the list, and the shows still ahead that they run: every one of the club for its admins. */
export interface Reader {
  meId: string | null
  isClubAdmin: boolean
  runs: Pick<SpaceSummaryDto, "id" | "name">[]
  /** Of the club, or of the shows they run. Empty until somebody asks for it: only the server knows. */
  noSong: PersonRefDto[]
}

/** The words on the chip, and what the list says when nobody is left in it. */
export function whoWords(
  t: TextsOf<"club">,
  who: Who,
  { isClubAdmin, runs }: Reader
): { chip: string; nobody: string } {
  const { noShow, notInShow, notInYours, noSong, noParts, invited } =
    t.people.only
  switch (who) {
    case "no-show": {
      if (isClubAdmin) return noShow
      if (runs.length !== 1) return notInYours
      const show = runs[0].name
      return {
        chip: notInShow.chip({ show }),
        nobody: notInShow.nobody({ show }),
      }
    }
    case "no-song":
      return {
        chip: noSong.chip,
        nobody: isClubAdmin ? noSong.nobody : noSong.nobodyInYours,
      }
    case "no-parts":
      return noParts
    case "invited":
      return invited
  }
}

export function belongsTo(
  who: Who,
  member: ListedMemberDto,
  { meId, runs, noSong }: Reader
): boolean {
  switch (who) {
    case "no-show":
      return (
        member.status === "active" &&
        member.id !== meId &&
        runs.length > 0 &&
        !runs.some((show) => member.showIds.includes(show.id))
      )
    case "no-song":
      return noSong.some((p) => p.memberId === member.id)
    case "no-parts":
      return member.status === "active" && member.capabilities.length === 0
    case "invited":
      return member.status === "invited"
  }
}

/** By name, part, address or who invited them, accents optional. */
export function matches(member: ListedMemberDto, search: string) {
  const needle = normalizeText(search)
  const has = (text: string | null) =>
    text !== null && normalizeText(text).includes(needle)
  const byName = [
    member.name,
    ...member.capabilities,
    member.invitedByName,
  ].some(has)
  return {
    found: byName || has(member.email),
    /** Nothing else in the row says why it is in the list. */
    byEmail: !byName && has(member.email),
  }
}
