import { LIMITS } from '../contracts/api';
import type { InvitationDto } from '../contracts/api';
import type { Db, Tx } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { recordEvent } from './club-history';
import type { ClubEventInput } from './club-history';
import { memberName } from './mappers';
import type { Viewer } from './request-context';

/**
 * Invitations by email that this person can answer. One to a club they are in already is not among them: their Google
 * address changed, and the club invited the new one.
 */
export const waitingFor = ({
  userId,
  email,
}: Pick<Viewer, 'userId' | 'email'>) =>
  ({
    email,
    userId: null,
    workspace: { members: { none: { userId } } },
  }) satisfies Prisma.MemberWhereInput;

export async function invitationsOf(
  db: Db,
  person: Pick<Viewer, 'userId' | 'email'>,
): Promise<InvitationDto[]> {
  const rows = await db.member.findMany({
    where: waitingFor(person),
    include: { workspace: true, invitedBy: { include: { user: true } } },
    orderBy: { id: 'desc' },
    take: LIMITS.invitationsAtOnce,
  });
  return rows.map((row) => ({
    id: row.id,
    workspaceName: row.workspace.name,
    invitedByName: row.invitedBy ? memberName(row.invitedBy) : null,
  }));
}

type Named = Pick<Viewer, 'userId' | 'name'>;

/** The person said yes: the waiting place is theirs, with the shows and the parts it was given meanwhile. */
export async function takePlace(
  tx: Tx,
  person: Named,
  memberId: string,
  via: ClubEventInput['via'],
  acceptedBy?: Named,
) {
  const member = await tx.member.update({
    where: { id: memberId },
    data: { userId: person.userId, joinedAt: new Date(), invitedById: null },
    include: { workspace: true, spaces: { select: { spaceId: true } } },
  });
  await noteJoined(tx, member.workspaceId, person, via, acceptedBy);
  return member;
}

/** For everybody who gets into a club, whatever the way: the line in its history, and no request is left to answer. */
export async function noteJoined(
  tx: Tx,
  workspaceId: string,
  person: Named,
  via: ClubEventInput['via'],
  /** The club admin who said yes to their request. */
  acceptedBy?: Named,
): Promise<void> {
  await tx.joinRequest.deleteMany({
    where: { workspaceId, userId: person.userId },
  });
  await recordEvent(tx, {
    workspaceId,
    kind: 'member-joined',
    actor: person,
    via,
    ...(acceptedBy && {
      person: { userId: acceptedBy.userId, user: acceptedBy },
    }),
  });
}
