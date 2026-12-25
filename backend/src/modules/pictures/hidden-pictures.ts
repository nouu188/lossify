import { assertRoom } from '../../common/limits';
import { LIMITS } from '../../contracts/api';
import type { DriveRef } from '../../contracts/api';
import { because } from '../../contracts/problems';
import type { Db, Tx } from '../../database/prisma.service';
import type { HiddenPicture } from '../../generated/prisma/client';
import type { ListedPicture } from './sort-order';

// Pictures that admins took off a show. After a change here the letters of the sorting have to follow, in the same
// transaction: settleLetters (sort-rows.ts).

/** `copyOf`: see schema.prisma. */
export type Hidden = Pick<HiddenPicture, 'driveId' | 'copyOf'>;

const hiddenOf = (db: Db, spaceId: string): Promise<Hidden[]> =>
  db.hiddenPicture.findMany({
    where: { spaceId },
    select: { driveId: true, copyOf: true },
  });

/** Which pictures an admin has not taken off this show. */
export async function shownIn(
  db: Db,
  spaceId: string,
): Promise<(file: Pick<DriveRef, 'driveId'>) => boolean> {
  const rows = await hiddenOf(db, spaceId);
  const hidden = new Set(rows.map((row) => row.driveId));
  return (file) => !hidden.has(file.driveId);
}

/** Takes pictures off every page of a show. false: that is nothing new. */
export async function hide(
  tx: Tx,
  spaceId: string,
  pictures: Hidden[],
): Promise<boolean> {
  const rows = await hiddenOf(tx, spaceId);
  const isNew = ({ driveId }: Hidden) =>
    !rows.some((row) => row.driveId === driveId);
  const added = pictures.filter(isNew);
  const max = LIMITS.hiddenPicturesPerShow;
  if (added.length > 0)
    assertRoom(
      rows.length + added.length,
      max,
      because('picture/many-hidden', { max }),
    );
  await tx.hiddenPicture.createMany({
    data: added.map(({ driveId, copyOf }) => ({ spaceId, driveId, copyOf })),
  });
  return added.length > 0;
}

/** Brings pictures back, and the exact copies that went with them. Returns what was hidden. */
export async function unhide(
  tx: Tx,
  spaceId: string,
  driveIds: string[],
): Promise<Hidden[]> {
  const rows = await hiddenOf(tx, spaceId);
  const first = ({ driveId, copyOf }: Hidden) => copyOf ?? driveId;
  const asked = new Set(
    rows.filter((row) => driveIds.includes(row.driveId)).map(first),
  );
  const back = rows.filter((row) => asked.has(first(row)));
  await tx.hiddenPicture.deleteMany({
    where: { spaceId, driveId: { in: back.map((row) => row.driveId) } },
  });
  return back;
}

/**
 * Exact copies of a hidden picture go with it. Else one of them would take its place in the sorting as soon as its owner
 * deletes the file. As many as there is room for.
 */
export async function hideCopies(
  tx: Tx,
  spaceId: string,
  files: readonly ListedPicture[],
): Promise<void> {
  const rows = await hiddenOf(tx, spaceId);
  const hidden = new Map(rows.map((row) => [row.driveId, row]));
  const firstOf = new Map<string, string>();
  for (const { driveId, checksum } of files) {
    const row = hidden.get(driveId);
    if (row && checksum && !firstOf.has(checksum))
      firstOf.set(checksum, row.copyOf ?? driveId);
  }
  const copies = new Map<string, string>();
  for (const { driveId, checksum } of files) {
    const first = checksum && firstOf.get(checksum);
    if (first && first !== driveId) copies.set(driveId, first);
  }
  for (const [driveId, copyOf] of copies)
    if (hidden.has(driveId) && hidden.get(driveId)?.copyOf !== copyOf)
      await tx.hiddenPicture.update({
        where: { spaceId_driveId: { spaceId, driveId } },
        data: { copyOf },
      });
  const room = LIMITS.hiddenPicturesPerShow - rows.length;
  await tx.hiddenPicture.createMany({
    data: [...copies]
      .filter(([driveId]) => !hidden.has(driveId))
      .slice(0, Math.max(0, room))
      .map(([driveId, copyOf]) => ({ spaceId, driveId, copyOf })),
  });
}
