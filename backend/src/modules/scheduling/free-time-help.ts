import type {
  FreeTimeHelpDto,
  TimeRangeDto,
  WriterDto,
} from '../../contracts/api';
import { LIMITS } from '../../contracts/api';
import {
  applyChange,
  subtractIntervals,
  todayYmd,
  zonedToInstant,
} from '../../contracts/logic';
import type { Interval } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import {
  asJson,
  parseIntervals,
  parseWriters,
} from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import type { Db, Tx } from '../../database/prisma.service';

export const tooManyFreeTimes = because('free-time/max', {
  max: LIMITS.slotsPerPerson,
});

export interface Difference {
  added: Interval[];
  removed: Interval[];
}

/**
 * What the blocks have and the person's own word (`before`) has not, and the other way round, without what is over.
 * Compared from the start of today and not from this moment, or a running evening would read "19:07 to 21:00".
 */
export function difference(
  before: Interval[],
  slots: Interval[],
  today: number,
  now: number,
): Difference {
  const past = [{ start: -Infinity, end: today }];
  const isAhead = (piece: Interval) => piece.end > now;
  const without = (list: Interval[], gone: Interval[]) =>
    subtractIntervals(list, [...past, ...gone]).filter(isAhead);
  return { added: without(slots, before), removed: without(before, slots) };
}

/**
 * `before` after the person changed something themselves: the hours that their request names (`own`) are their word now, as
 * they are in `next`. All others stay as they were. Whoever corrects one hour of an evening that a helper entered has said
 * nothing about the rest of it.
 */
export function ownWord(
  before: Interval[],
  next: Interval[],
  own: Interval[],
): Interval[] {
  const free = subtractIntervals(next, subtractIntervals(next, own));
  return applyChange(before, { remove: own, add: free });
}

export const startOfToday = (timeZone: string, now: number): number =>
  zonedToInstant(todayYmd(timeZone, now), '00:00', timeZone).getTime();

export const toInterval = (s: { startsAt: Date; endsAt: Date }): Interval => ({
  start: s.startsAt.getTime(),
  end: s.endsAt.getTime(),
});

const toRangeDto = ({ start, end }: Interval): TimeRangeDto => ({
  startsAt: new Date(start).toISOString(),
  endsAt: new Date(end).toISOString(),
});

/** What others changed in the free time of these people. Nobody without such a change is in it. */
export async function loadHelp(
  db: Db,
  memberIds: string[],
  timeZone: string,
  now = Date.now(),
): Promise<Map<string, FreeTimeHelpDto>> {
  const help = new Map<string, FreeTimeHelpDto>();
  const rows = await db.freeTimeHelp.findMany({
    where: { memberId: { in: memberIds } },
  });
  if (rows.length === 0) return help;
  const today = startOfToday(timeZone, now);
  const slots = await db.availabilitySlot.findMany({
    where: {
      memberId: { in: rows.map((r) => r.memberId) },
      endsAt: { gt: new Date(today) },
    },
  });
  for (const { memberId, writers, before, at } of rows) {
    const theirs = slots.filter((s) => s.memberId === memberId).map(toInterval);
    const { added, removed } = difference(
      parseIntervals(before),
      theirs,
      today,
      now,
    );
    if (added.length + removed.length > 0)
      help.set(memberId, {
        by: parseWriters(writers),
        at: at.toISOString(),
        added: added.map(toRangeDto),
        removed: removed.map(toRangeDto),
      });
  }
  return help;
}

/** The row FreeTimeHelp, read. */
export interface Help {
  writers: WriterDto[];
  before: Interval[];
  at: Date;
}

/** A change that is written, for the note about it. */
export interface Written {
  /** Who did it for the person. Nobody = they did it themselves. */
  by: WriterDto[];
  /** The person's blocks before and after, without those that ended before today. */
  prev: Interval[];
  next: Interval[];
  /** The hours that the request names, those that go and those that come. */
  own: Interval[];
  today: number;
  now: number;
}

/** What still waits for the person's word after one more change. null = nothing, all of it is their own. */
export function helpAfter(
  help: Help | null,
  { by, prev, next, own, today, now }: Written,
): Help | null {
  const differs = (before: Interval[], blocks: Interval[]) => {
    const { added, removed } = difference(before, blocks, today, now);
    return added.length + removed.length > 0;
  };
  // What helpers changed can be over by now. Then it needs no answer any more.
  const open = help && differs(help.before, prev) ? help : null;
  let after = open;
  if (by.length > 0 && differs(prev, next)) {
    const isNew = ({ memberId }: WriterDto) =>
      by.some((writer) => writer.memberId === memberId);
    const others = open?.writers.filter((w) => !isNew(w)) ?? [];
    after = {
      writers: [...others, ...by],
      before: open?.before ?? prev,
      at: new Date(now),
    };
  } else if (by.length === 0 && open) {
    after = { ...open, before: ownWord(open.before, next, own) };
  }
  if (!after || !differs(after.before, next)) return null;
  return { ...after, before: after.before.filter((b) => b.end > today) };
}

/** Somebody's blocks, ascending, without those that ended before today. */
export async function blocksSince(
  db: Db,
  memberId: string,
  today: number,
): Promise<Interval[]> {
  const slots = await db.availabilitySlot.findMany({
    where: { memberId, endsAt: { gt: new Date(today) } },
    orderBy: { startsAt: 'asc' },
  });
  return slots.map(toInterval);
}

export async function readHelp(db: Db, memberId: string): Promise<Help | null> {
  const row = await db.freeTimeHelp.findUnique({ where: { memberId } });
  return (
    row && {
      writers: parseWriters(row.writers),
      before: parseIntervals(row.before),
      at: row.at,
    }
  );
}

/** Call it in the transaction of every change of free time. */
export async function noteFreeTime(
  tx: Tx,
  memberId: string,
  change: Written,
): Promise<void> {
  const help = await readHelp(tx, memberId);
  const after = helpAfter(help, change);
  if (after) {
    // What a helper takes away stays in it and is no slot any more. Without a limit of its own a script could fill it.
    const isMore = after.before.length > (help?.before.length ?? 0);
    if (change.by.length === 0 && isMore)
      assertRoom(after.before.length, LIMITS.slotsPerPerson, tooManyFreeTimes);
    const data = {
      writers: asJson(after.writers),
      before: asJson(after.before),
      at: after.at,
    };
    await tx.freeTimeHelp.upsert({
      where: { memberId },
      create: { memberId, ...data },
      update: data,
    });
  } else if (help) {
    await tx.freeTimeHelp.delete({ where: { memberId } });
  }
}
