import type {
  RehearsalDto,
  RehearsalWarning,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import type { useOpenRow } from "@/hooks/use-open-row"
import { memberName } from "@/lib/names"
import { warningText } from "@/pages/show/rehearsals/rehearsal-model"
import { inShort, withoutThem } from "@/pages/show/rehearsals/without-them"
import type { TextsOf } from "@/texts/packs"

/** What every rehearsal of the page needs to know about the show. */
export interface RowContext {
  now: number
  showName: string
  /** The songs of the lineup, in running order. */
  lineupIds: string[]
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
  showNames: Map<string, string>
  /** null: not known, or not for the caller to see. */
  slotsByMember: Map<string, Interval[]> | null
  /** The rehearsal whose answers are open. */
  answers: ReturnType<typeof useOpenRow>
  /** Only for show admins. */
  manage: {
    onSend: (r: RehearsalDto) => void
    onDelete: (r: RehearsalDto) => void
  } | null
}

/** What a rehearsal needs to show its answers. */
export const answersOf = (
  rehearsal: RehearsalDto,
  warnings: RehearsalWarning[],
  { now, showName, memberById, slotsByMember }: RowContext
) => ({
  rehearsal,
  showName,
  memberById,
  slotsByMember,
  now,
  notFree: warnings.flatMap((w) => (w.type === "not-free" ? w.memberIds : [])),
  isOver: Date.parse(rehearsal.endsAt) <= now,
})

/** What to keep in mind: the songs that fall apart, then what is wrong with the booking. `all`: without shortening. */
export function thingsToKnow(
  t: TextsOf<"show">,
  r: RehearsalDto,
  warnings: RehearsalWarning[],
  { lineupIds, songById, memberById, showNames }: RowContext,
  all = false
): string[] {
  const songs = (r.fullCast ? lineupIds : r.songIds).flatMap(
    (id) => songById.get(id) ?? []
  )
  const missing = withoutThem(t, r.replies, songs, (id) =>
    memberName(t, memberById, id)
  )
  return [
    ...(all ? missing : inShort(t, missing)),
    // Whose free time does not fit stands next to their name.
    ...warnings
      .filter((w) => w.type !== "not-free")
      .map((w) => warningText(t, w, memberById, showNames)),
  ]
}
