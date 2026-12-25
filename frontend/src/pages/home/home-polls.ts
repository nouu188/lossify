import type {
  HomeShowDto,
  RehearsalDto,
  RehearsalPollDto,
} from "@/contracts/api"
import { isNeededIn } from "@/lib/polls"

export interface HomePoll {
  show: HomeShowDto["space"]
  poll: RehearsalPollDto
  /** The rehearsal, when it has a time already and gets another one. */
  rehearsal?: RehearsalDto
}

/** Every rehearsal whose time is being chosen and that needs the reader, whether it has one already or not. The nearest answer day first. */
export const pollsOnHome = (
  shows: Pick<HomeShowDto, "space" | "polls" | "nextRehearsals">[],
  meId: string | null
): HomePoll[] =>
  shows
    .flatMap(({ space, polls, nextRehearsals }) =>
      [
        ...polls.map((poll) => ({ poll })),
        ...nextRehearsals.flatMap((rehearsal) =>
          rehearsal.again ? { poll: rehearsal.again, rehearsal } : []
        ),
      ].map((asked) => ({ show: space, ...asked }))
    )
    .filter(
      ({ poll }) =>
        poll.state === "open" && poll.times.length > 0 && isNeededIn(poll, meId)
    )
    .sort(
      (a, b) =>
        a.poll.answerBy.localeCompare(b.poll.answerBy) ||
        a.poll.times[0].startsAt.localeCompare(b.poll.times[0].startsAt)
    )
