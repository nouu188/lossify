import { AppError } from '../../common/app-error';
import { memberName } from '../../common/mappers';
import type { MemberWithUser } from '../../common/mappers';
import { asJson, parseLineup } from '../../common/json-columns';
import { isFinalized } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import type { DuplicateSongDto, LineupSection } from '../../contracts/api';
import type { SpaceSong } from '../../generated/prisma/client';
import type { Db } from '../../database/prisma.service';

/** Reads Space.lineup inside a transaction (or outside one for a read). Never trusts stored Json. */
export async function readLineup(
  db: Db,
  spaceId: string,
): Promise<LineupSection[]> {
  const space = await db.space.findUniqueOrThrow({
    where: { id: spaceId },
    select: { lineup: true },
  });
  return parseLineup(space.lineup);
}

/** Writes Space.lineup. Only call with a value produced by contracts/logic.ts. */
export async function writeLineup(
  tx: Db,
  spaceId: string,
  lineup: LineupSection[],
): Promise<void> {
  await tx.space.update({
    where: { id: spaceId },
    data: { lineup: asJson(lineup) },
  });
}

/** Everybody in the show, with the moment they came. Whoever left and was added again has another one. */
export async function inShowSince(
  tx: Db,
  spaceId: string,
): Promise<Map<string, number>> {
  const people = await tx.spaceMember.findMany({
    where: { spaceId },
    select: { memberId: true, createdAt: true },
  });
  return new Map(people.map((p) => [p.memberId, p.createdAt.getTime()]));
}

/** 409 song/duplicate with the existing song, so the UI can offer "Open it". */
export function duplicateSongError(
  row: SpaceSong & { proposedBy: MemberWithUser | null },
  lineup: LineupSection[],
): AppError {
  const finalized = isFinalized(lineup, row.id);
  const proposedByName = row.proposedBy ? memberName(row.proposedBy) : null;
  const existing: DuplicateSongDto = {
    id: row.id,
    title: row.title,
    artist: row.artist,
    proposedByName,
    finalized,
  };
  return new AppError(
    409,
    'song/duplicate',
    because('song/exists', {
      title: row.title,
      inLineup: finalized,
      proposedBy: proposedByName,
    }),
    { existing },
  );
}
