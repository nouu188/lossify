import { FORMER_MEMBER } from '../contracts/constants';
import { gearKey } from '../contracts/logic';
import type { Tx } from '../database/prisma.service';
import type { GearBringer, GearItem, Space } from '../generated/prisma/client';
import { showDayOf } from './gear-list';

/** All that is decided about one thing. A row that was stored before still has its id, its age and its version. */
export interface GearDecision
  extends
    Pick<
      GearItem,
      'name' | 'key' | 'isAdded' | 'note' | 'atVenue' | 'isOff' | 'hereOn'
    >,
    Partial<Pick<GearItem, 'id' | 'createdAt' | 'version'>> {
  /** Without `createdAt`: chosen now. */
  bringers: (Pick<
    GearBringer,
    'memberId' | 'answer' | 'answerFor' | 'setById' | 'setByName'
  > & { createdAt?: Date })[];
}

export const nothingAbout = (name: string): GearDecision => ({
  name,
  key: gearKey(name),
  isAdded: false,
  note: '',
  atVenue: null,
  isOff: false,
  hereOn: null,
  bringers: [],
});

/** By what is stored, also where it does not count for the day or the venue as they are now. */
export const saysNothing = (thing: GearDecision): boolean =>
  !thing.isAdded &&
  !thing.isOff &&
  thing.note === '' &&
  thing.atVenue === null &&
  thing.hereOn === null &&
  thing.bringers.length === 0;

/** `row`: as it is stored, null = not at all. `next`: as it is to be, null = not at all. Always with a higher version. */
export async function saveGear(
  tx: Tx,
  spaceId: string,
  row: Pick<GearItem, 'id' | 'version'> | null,
  next: GearDecision | null,
): Promise<Pick<GearItem, 'id' | 'version'> | null> {
  if (!next) {
    if (row) await tx.gearItem.delete({ where: { id: row.id } });
    return null;
  }
  const { name, key, isAdded, note, atVenue, isOff, hereOn } = next;
  const { version = 0 } = row ?? next;
  const data = {
    name,
    key,
    isAdded,
    note,
    atVenue,
    isOff,
    hereOn,
    version: version + 1,
  };
  const people = next.bringers.map((person) => ({
    memberId: person.memberId,
    answer: person.answer,
    answerFor: person.answerFor,
    setById: person.setById,
    setByName: person.setByName,
    createdAt: person.createdAt,
  }));
  if (row)
    return tx.gearItem.update({
      where: { id: row.id },
      data: { ...data, bringers: { deleteMany: {}, create: people } },
    });
  const { id, createdAt } = next;
  return tx.gearItem.create({
    data: { ...data, id, createdAt, spaceId, bringers: { create: people } },
  });
}

/**
 * What a new venue or day changes in the list. What was said for the old one stops counting by itself (gear-list.ts). But
 * the first venue is not another one, and whoever moves the show knows the new day: their own "yes" comes along.
 */
export async function moveGear(
  tx: Tx,
  before: Space,
  after: Space,
  { memberId, timeZone }: { memberId: string; timeZone: string },
): Promise<void> {
  const spaceId = after.id;
  if (before.venue === '' && after.venue !== '')
    await tx.gearItem.updateMany({
      where: { spaceId, atVenue: '' },
      data: { atVenue: after.venue },
    });
  const [was, is] = [before, after].map(({ eventAt }) =>
    showDayOf(eventAt, timeZone),
  );
  if (was === is) return;
  const theirYes = { memberId, answer: 'yes', answerFor: was };
  await tx.gearItem.updateMany({
    where: { spaceId, bringers: { some: theirYes } },
    data: { version: { increment: 1 } },
  });
  await tx.gearBringer.updateMany({
    where: { ...theirYes, item: { spaceId } },
    data: { answerFor: is },
  });
}

/**
 * Whose word about a thing, or about a time of a rehearsal, can come back: that of whoever is in the show. Whoever wrote it
 * down for them may have left the club since.
 */
export async function whoCanComeBack<
  P extends Pick<GearBringer, 'memberId' | 'setById' | 'setByName'>,
>(tx: Tx, spaceId: string, people: P[]): Promise<P[]> {
  const memberIds = people.map((person) => person.memberId);
  const inShow = await tx.spaceMember.findMany({
    where: { spaceId, memberId: { in: memberIds } },
    select: { memberId: true },
  });
  const isInShow = new Set(inShow.map((person) => person.memberId));
  const inClub = await tx.member.findMany({
    where: { id: { in: people.flatMap((person) => person.setById ?? []) } },
    select: { id: true },
  });
  const isInClub = new Set(inClub.map(({ id }) => id));
  return people
    .filter(({ memberId }) => isInShow.has(memberId))
    .map((person) =>
      person.setById === null || isInClub.has(person.setById)
        ? person
        : { ...person, setById: null, setByName: FORMER_MEMBER },
    );
}
