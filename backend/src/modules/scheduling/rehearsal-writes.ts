import type { SpaceAccess } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import { asJson, parseStringArray } from '../../common/json-columns';
import { assertRoom } from '../../common/limits';
import { REHEARSAL_INCLUDE } from '../../common/mappers';
import type { RehearsalRow } from '../../common/mappers';
import { isMoved } from '../../common/undo-memory';
import { LIMITS } from '../../contracts/api';
import type { CreateRehearsalInput, RehearsalDto } from '../../contracts/api';
import { isSameRehearsal } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import type { Tx } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';

/*
 * How a rehearsal is written, by hand and out of a time that was chosen together. Inside a transaction, after lockSpace and with
 * everything about the caller and the songs checked.
 */

/** For the rehearsal that is in the way, as the caller may read it. */
type ToDto = (row: RehearsalRow) => RehearsalDto;

/** The columns that a create and an update both write. */
const toColumns = (input: CreateRehearsalInput) => ({
  startsAt: new Date(input.startsAt),
  endsAt: new Date(input.endsAt),
  location: input.location,
  note: input.note,
  fullCast: input.fullCast,
  songIds: asJson(input.songIds),
});

/** `more`: for one whose time was chosen together. */
export async function insertRehearsal(
  tx: Tx,
  { space, member }: SpaceAccess,
  input: CreateRehearsalInput,
  toDto: ToDto,
  more: Pick<
    Prisma.RehearsalUncheckedCreateInput,
    'id' | 'version' | 'changedAt'
  > = {},
): Promise<RehearsalRow> {
  const columns = { spaceId: space.id, ...toColumns(input) };
  await assertNotDuplicate(tx, columns, toDto);
  const planned = await tx.rehearsal.count({ where: { spaceId: space.id } });
  assertRoom(
    planned + 1,
    LIMITS.rehearsalsPerShow,
    because('rehearsal/max', { max: LIMITS.rehearsalsPerShow }),
  );
  return tx.rehearsal.create({
    data: {
      ...more,
      ...columns,
      updatedById: member.id,
    },
    include: REHEARSAL_INCLUDE,
  });
}

/** `called`: who is needed at it from now on. */
export async function moveRehearsal(
  tx: Tx,
  { space, member }: SpaceAccess,
  existing: RehearsalRow,
  input: CreateRehearsalInput,
  called: string[],
  toDto: ToDto,
): Promise<RehearsalRow> {
  const { id } = existing;
  const columns = toColumns(input);
  await assertNotDuplicate(tx, { id, spaceId: space.id, ...columns }, toDto);
  const now = Date.now();
  // "Changed · was …": remember the old time and place when a rehearsal still ahead moves.
  const moved = isMoved(existing, columns);
  const tracksChange = moved && existing.startsAt.getTime() > now;
  // Other times were possible instead of the old one. Another place does not answer that.
  if (isMoved(existing, { ...columns, location: existing.location }))
    await tx.rehearsalPoll.deleteMany({ where: { id } });
  // A yes to Tuesday is not a yes to Thursday: everyone answers again. Whoever moves it knows the new time, so
  // their yes stays while they are called. When it is over, nobody can answer again: a correction keeps the answers.
  if (moved && columns.endsAt.getTime() > now) {
    const ownYes = { memberId: member.id, reply: 'yes' };
    await tx.rehearsalReply.deleteMany({
      where: {
        rehearsalId: id,
        ...(called.includes(member.id) && { NOT: ownYes }),
      },
    });
  }
  return tx.rehearsal.update({
    where: { id },
    data: {
      ...columns,
      ...(tracksChange && {
        previous: asJson({
          startsAt: existing.startsAt.toISOString(),
          endsAt: existing.endsAt.toISOString(),
          location: existing.location,
        }),
        changedAt: new Date(now),
      }),
      updatedById: member.id,
      version: { increment: 1 },
    },
    include: REHEARSAL_INCLUDE,
  });
}

/** Same time, place, songs and cast flag as another rehearsal of this show → 409 with that rehearsal. `id`: not this one. */
export async function assertNotDuplicate(
  tx: Tx,
  { id, spaceId, ...facts }: Facts & { id?: string; spaceId: string },
  toDto: ToDto,
): Promise<void> {
  const rows = await tx.rehearsal.findMany({
    where: { spaceId, id: { not: id } },
    include: REHEARSAL_INCLUDE,
  });
  const dup = rows.find((r) => isSameRehearsal(toPlain(r), toPlain(facts)));
  if (dup) {
    throw new AppError(
      409,
      'rehearsal/duplicate',
      because('rehearsal/exists'),
      { existing: toDto(dup) },
    );
  }
}

type Facts = Pick<
  RehearsalRow,
  'startsAt' | 'endsAt' | 'location' | 'fullCast'
> & { songIds: unknown };
const toPlain = (r: Facts) => ({
  start: r.startsAt.getTime(),
  end: r.endsAt.getTime(),
  location: r.location,
  fullCast: r.fullCast,
  songIds: parseStringArray(r.songIds),
});
