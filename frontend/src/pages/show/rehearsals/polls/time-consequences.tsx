import type { PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { rehearsalWarnings } from "@/contracts/logic"
import { memberName } from "@/lib/names"
import { freeButSilent, spanOfTime } from "@/lib/polls"
import { warningText } from "@/pages/show/rehearsals/rehearsal-model"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { inShort, withoutThem } from "@/pages/show/rehearsals/without-them"
import { useTexts } from "@/texts"

/** What setting this time would mean, for whoever runs it: who comes, what falls apart, who else may come, what is in the way. */
export function TimeConsequences({
  poll,
  time,
  ctx: {
    now,
    lineupIds,
    songById,
    memberById,
    showNames,
    slotsByMember,
    polls,
  },
}: {
  poll: RehearsalPollDto
  time: PollTimeDto
  ctx: RowContext
}) {
  const t = useTexts("show")
  const { counts, answers } = time
  const { start, end } = spanOfTime(time)
  const { fullCast, calledMemberIds, songIds, location, spaceId, id } = poll
  const songs = (fullCast ? lineupIds : songIds).flatMap(
    (songId) => songById.get(songId) ?? []
  )
  const lost = inShort(
    t,
    withoutThem(t, answers, songs, (memberId) =>
      memberName(t, memberById, memberId)
    )
  )
  // Of a time that somebody only suggests nobody else was asked, so that nobody has marked it is news too.
  const free =
    slotsByMember && start < polls.freeTimeUntil
      ? freeButSilent(time, poll, slotsByMember).length
      : null
  const warnings = rehearsalWarnings(
    { id, spaceId, start, end, location, fullCast, songIds, calledMemberIds },
    {
      others: polls.bookings,
      slotsByMember: {},
      now,
      showAt: polls.showAt,
    }
  ).filter(
    (w) =>
      w.type === "double-booked" ||
      w.type === "location-busy" ||
      w.type === "after-show"
  )

  return (
    <>
      {counts && <p>{t.shared.poll.counts(counts)}</p>}
      {counts
        ? free !== null && free > 0 && <p>{t.polls.freeOfSilent(free)}</p>
        : free !== null && <p>{t.polls.free(free)}</p>}
      <WarningsList
        className="mt-0.5"
        items={[
          ...lost,
          ...warnings.map((w) => warningText(t, w, memberById, showNames)),
        ]}
      />
    </>
  )
}
