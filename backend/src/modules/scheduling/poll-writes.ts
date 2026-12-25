import { randomUUID } from 'node:crypto';
import { whoCanComeBack } from '../../common/gear-store';
import { asJson } from '../../common/json-columns';
import type { RehearsalRow } from '../../common/mappers';
import type { UndoData } from '../../common/undo-memory';
import type { RehearsalReply, WriterDto } from '../../contracts/api';
import type { Tx } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { PollAnswer } from '../../generated/prisma/client';
import type { PollTimeRow } from './poll-loader';

/*
 * The rows of the times of a rehearsal and of the answers to them. Who may do what, and when, is in rehearsal-polls.service.ts.
 */

/** `reply` null: taken back. `writer`: whoever writes it down for them. */
export async function saveAnswer(
  tx: Tx,
  timeId: string,
  memberId: string,
  reply: RehearsalReply | null,
  writer: WriterDto | null = null,
): Promise<void> {
  if (reply === null) {
    await tx.pollAnswer.deleteMany({ where: { timeId, memberId } });
    return;
  }
  const answer = {
    reply,
    setById: writer?.memberId ?? null,
    setByName: writer?.name ?? null,
  };
  await tx.pollAnswer.upsert({
    where: { timeId_memberId: { timeId, memberId } },
    create: { timeId, memberId, ...answer },
    update: answer,
  });
}

/** Another time for a rehearsal that is set: what they wished for goes, and a time that others want as well becomes theirs. */
export async function takeBackWishes(
  tx: Tx,
  times: PollTimeRow[],
  memberId: string,
): Promise<void> {
  for (const { id, suggestedById, answers } of times) {
    const wishes = answers.filter((a) => a.reply === 'yes');
    if (!wishes.some((a) => a.memberId === memberId)) continue;
    const [next] = wishes
      .filter((a) => a.memberId !== memberId)
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
    if (!next) {
      await tx.pollTime.delete({ where: { id } });
      continue;
    }
    await saveAnswer(tx, id, memberId, null);
    if (suggestedById === memberId)
      await tx.pollTime.update({
        where: { id },
        data: { suggestedById: next.memberId },
      });
  }
}

/** The time that was set stays. What members had suggested is only of interest to them from now on. */
export async function keepOnlyWishes(tx: Tx, times: PollTimeRow[]) {
  for (const { id, suggestedById, answers } of times) {
    const isWished = answers.some(
      (a) => a.memberId === suggestedById && a.reply === 'yes',
    );
    if (suggestedById === null || !isWished)
      await tx.pollTime.delete({ where: { id } });
    else
      await tx.pollAnswer.deleteMany({
        where: { timeId: id, memberId: { not: suggestedById } },
      });
  }
}

/**
 * The rehearsal gets longer, so a "yes" or "late" has to be given again. "No" is still true, and whoever changes it knows how long
 * it is. Each time gets another id: an answer from a page that still shows the old length finds nothing to answer.
 */
export async function askAgain(
  tx: Tx,
  pollId: string,
  changedBy: string,
  minutesBefore: number,
) {
  const { count } = await tx.pollAnswer.deleteMany({
    where: {
      time: { pollId },
      reply: { not: 'no' },
      NOT: { memberId: changedBy, reply: 'yes' },
    },
  });
  for (const { id } of await tx.pollTime.findMany({ where: { pollId } }))
    await tx.pollTime.update({ where: { id }, data: { id: randomUUID() } });
  // The page says why the question is back.
  if (count > 0)
    await tx.rehearsalPoll.update({
      where: { id: pollId },
      data: { minutesBefore },
    });
}

/**
 * Everything as it was before a time was set. What people have said about the rehearsal since is their answer to that time. `now`:
 * the rehearsal, which still has that time.
 */
export async function undoSetTime(
  tx: Tx,
  { poll, before, timeId, after }: UndoData['set-time'],
  now: RehearsalRow,
  undoneBy: string,
): Promise<void> {
  const { times, ...columns } = poll;
  const { id, spaceId } = poll;
  const version = now.version + 1;
  if (before) {
    await tx.rehearsalReply.deleteMany({ where: { rehearsalId: id } });
    await tx.rehearsal.update({
      where: { id },
      data: {
        startsAt: before.startsAt,
        endsAt: before.endsAt,
        previous:
          before.previous === null ? Prisma.DbNull : asJson(before.previous),
        changedAt: before.changedAt,
        updatedById: undoneBy,
        version,
      },
    });
    await tx.rehearsalReply.createMany({
      data: await whoCanComeBack(tx, spaceId, before.replies),
    });
  } else await tx.rehearsal.delete({ where: { id } });

  const answers = await whoCanComeBack(
    tx,
    spaceId,
    poll.state === 'open'
      ? withRepliesSince(times, timeId, after, now)
      : wishesStill(times, timeId, after, now),
  );
  // Whoever had suggested another time for a rehearsal that is set has thought better of it.
  if (poll.state !== 'open' && answers.length === 0) return;
  await tx.rehearsalPoll.create({
    data: {
      ...columns,
      songIds: asJson(columns.songIds),
      // Of a rehearsal that is set, its own version counts.
      version: before ? columns.version : version,
    },
  });
  await tx.pollTime.createMany({
    data: times.map(({ id, pollId, startsAt, suggestedById }) => ({
      id,
      pollId,
      startsAt,
      suggestedById,
    })),
  });
  await tx.pollAnswer.createMany({ data: answers });
}

type Replies = Pick<RehearsalRow, 'replies'>;

/** What was said about the rehearsal after its time was set. */
function repliesSince(after: Replies, now: Replies): RehearsalRow['replies'] {
  const writtenAt = new Map(
    after.replies.map((r) => [r.memberId, r.updatedAt.getTime()]),
  );
  return now.replies.filter(
    (r) => writtenAt.get(r.memberId) !== r.updatedAt.getTime(),
  );
}

/** While everybody is asked a reply is an answer to that time. One that an admin wrote down replaces nobody's own word. */
function withRepliesSince(
  times: PollTimeRow[],
  timeId: string,
  after: Replies,
  now: Replies,
): PollAnswer[] {
  const answers = times.flatMap((time) => time.answers);
  const isOwnWord = (memberId: string) =>
    answers.some(
      (a) =>
        a.timeId === timeId && a.memberId === memberId && a.setByName === null,
    );
  const since = repliesSince(after, now).filter(
    (r) => r.setByName === null || !isOwnWord(r.memberId),
  );
  const hasChanged = new Set([
    ...since.map((r) => r.memberId),
    // They took their word back.
    ...after.replies
      .map((r) => r.memberId)
      .filter((id) => !now.replies.some((r) => r.memberId === id)),
  ]);
  return [
    ...answers.filter(
      (a) => a.timeId !== timeId || !hasChanged.has(a.memberId),
    ),
    ...since.map(({ memberId, reply, setById, setByName, updatedAt }) => ({
      timeId,
      memberId,
      reply,
      setById,
      setByName,
      updatedAt,
    })),
  ];
}

/**
 * Another time for a rehearsal that is set was a wish of a few, and nobody else was asked: the replies since are about a time that
 * the rehearsal has no longer. Only somebody who says themselves that they can't come then does not wish for it any more.
 */
function wishesStill(
  times: PollTimeRow[],
  timeId: string,
  after: Replies,
  now: Replies,
): PollAnswer[] {
  const cannot = new Set(
    repliesSince(after, now)
      .filter((r) => r.reply === 'no' && r.setByName === null)
      .map((r) => r.memberId),
  );
  return times
    .flatMap((time) => time.answers)
    .filter((a) => a.timeId !== timeId || !cannot.has(a.memberId));
}
