import { LIMITS } from '../contracts/api';
import type {
  JoinRequestDto,
  MyJoinRequestDto,
  WaitingRequestDto,
} from '../contracts/api';
import {
  DAY,
  normalizeText,
  sameName,
  todayYmd,
  zonedToInstant,
} from '../contracts/logic';
import type { Db, Tx } from '../database/prisma.service';
import type { JoinRequest } from '../generated/prisma/client';
import { asJson } from './json-columns';

type Times = Pick<JoinRequest, 'createdAt' | 'declinedAt'>;

/**
 * From when somebody can ask again whom the club declined: the first minute of that day where the club is, because the page
 * names only the day. null = the request still waits.
 */
export function askAgainAt(
  { createdAt, declinedAt }: Times,
  timeZone: string,
): Date | null {
  if (!declinedAt) return null;
  const over = Math.min(
    declinedAt.getTime() + LIMITS.declinedRequestDays * DAY,
    createdAt.getTime() + LIMITS.joinRequestDays * DAY,
  );
  return zonedToInstant(todayYmd(timeZone, over), '00:00', timeZone);
}

/** They can ask again, so the row counts as gone, also before the daily clean-up deletes it. */
export const isGone = (
  request: Times,
  timeZone: string,
  now = Date.now(),
): boolean => (askAgainAt(request, timeZone)?.getTime() ?? Infinity) <= now;

/** For somebody whom an admin removes: as if they had asked and were declined now. Nobody but they can see it. */
export async function keepFromAsking(
  tx: Tx,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const now = new Date();
  const declined = {
    capabilities: asJson([]),
    note: null,
    createdAt: now,
    declinedAt: now,
  };
  await tx.joinRequest.upsert({
    where: { workspaceId_userId: { workspaceId, userId } },
    create: { workspaceId, userId, ...declined },
    update: declined,
  });
}

/** What the person sees of their own request. */
export function toMyJoinRequest(
  request: JoinRequest | null,
  timeZone: string,
): MyJoinRequestDto | null {
  if (!request || isGone(request, timeZone)) return null;
  return {
    id: request.id,
    createdAt: request.createdAt.toISOString(),
    askAgainAt: askAgainAt(request, timeZone)?.toISOString() ?? null,
  };
}

/** Of one person, in every club. LIMITS.joinRequestsPerPerson keeps the list short. */
export async function waitingRequestsOf(
  db: Db,
  userId: string,
): Promise<WaitingRequestDto[]> {
  const rows = await db.joinRequest.findMany({
    where: { userId, declinedAt: null },
    include: { workspace: { select: { name: true } } },
    orderBy: { id: 'desc' },
  });
  return rows.map(({ id, workspaceId, workspace }) => ({
    id,
    workspaceId,
    workspaceName: workspace.name,
  }));
}

/** What somebody chose, as far as the club has it, in the spelling of the club. Anything else is a text of their own. */
export const partsOfClub = (chosen: string[], parts: string[]): string[] =>
  parts.filter((part) => chosen.some((name) => sameName(name, part)));

/**
 * Which of the people who wait an admin should look at twice. Names come from Google and can be invented, so accents,
 * capitals and signs do not make another name.
 */
export function markRequests(
  waiting: { userId: string; name: string }[],
  /** Names of the people who have joined. */
  memberNames: string[],
  /** User ids of people whom an admin removed. */
  removed: ReadonlySet<string>,
): Map<string, JoinRequestDto['mark']> {
  const times = new Map<string, number>();
  for (const name of [...memberNames, ...waiting.map((w) => w.name)]) {
    const key = normalizeText(name);
    times.set(key, (times.get(key) ?? 0) + 1);
  }
  return new Map(
    waiting.map(({ userId, name }) => {
      if (removed.has(userId)) return [userId, 'removed'];
      const isAlone = times.get(normalizeText(name)) === 1;
      return [userId, isAlone ? null : 'same-name'];
    }),
  );
}
