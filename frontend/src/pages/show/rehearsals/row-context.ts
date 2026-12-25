import type {
  RehearsalDto,
  RehearsalWarning,
  SongDto,
  SpaceMemberDto,
} from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import type { useOpenRow } from "@/hooks/use-open-row"
import { memberName } from "@/lib/names"
import type { Booking } from "@/pages/show/rehearsals/bookings"
import type { usePollActions } from "@/pages/show/rehearsals/polls/use-poll-actions"
import type { useSetTime } from "@/pages/show/rehearsals/polls/use-set-time"
import { warningText } from "@/pages/show/rehearsals/rehearsal-model"
import { inShort, withoutThem } from "@/pages/show/rehearsals/without-them"
import type { TextsOf } from "@/texts/packs"

export interface PollContext {
  /** The reader's own free time. null: not known. */
  freeTime: Interval[] | null
  /** Nothing is known of anybody's free time after this. */
  freeTimeUntil: number
  /** Everything booked in the club, as far as the reader may know. */
  bookings: Booking[]
  showAt: number
  onSet: ReturnType<typeof useSetTime>["setTime"]
  settingId: string | undefined
  /** Its time was set on this page a moment ago. It keeps its id, so a link to the question would lead away to it. */
  setHereId: string | undefined
  actions: ReturnType<typeof usePollActions>
}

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
  /** Whether the reader may write down what others say. The admins of a show only until it is over. */
  mayWriteDown: boolean
  /** Choosing times together. */
  polls: PollContext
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
  { now, showName, memberById, slotsByMember, mayWriteDown }: RowContext
) => ({
  rehearsal,
  showName,
  memberById,
  slotsByMember,
  now,
  mayWriteDown,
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
