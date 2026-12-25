import { memberName } from '../../common/mappers';
import type { Db } from '../../database/prisma.service';
import type {
  PollAnswer,
  PollTime,
  Prisma,
  RehearsalPoll,
} from '../../generated/prisma/client';

export type PollTimeRow = PollTime & { answers: PollAnswer[] };
export type PollRow = RehearsalPoll & { times: PollTimeRow[] };

/** Soonest time first. */
export const POLL_INCLUDE = {
  times: { include: { answers: true }, orderBy: { startsAt: 'asc' } },
} as const;

/** One query while there are none, three otherwise. */
export const loadPolls = (
  db: Db,
  where: Prisma.RehearsalPollWhereInput,
): Promise<PollRow[]> =>
  db.rehearsalPoll.findMany({ where, include: POLL_INCLUDE });

/** The names of everybody who has answered or suggested a time, by member id. */
export async function namesIn(
  db: Db,
  polls: PollRow[],
): Promise<Map<string, string>> {
  const ids = polls
    .flatMap((poll) => poll.times)
    .flatMap((time) => [
      time.suggestedById ?? [],
      time.answers.map((answer) => answer.memberId),
    ])
    .flat();
  if (ids.length === 0) return new Map();
  const members = await db.member.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: { id: true, email: true, user: { select: { name: true } } },
  });
  return new Map(members.map((m) => [m.id, memberName(m)]));
}
