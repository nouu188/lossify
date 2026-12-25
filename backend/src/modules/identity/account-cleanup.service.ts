import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { logSecurity } from '../../common/security-log';
import { HISTORY, LIMITS, UNUSED_CLUB_DAYS } from '../../contracts/api';
import { FORMER_MEMBER, REPLY_NOTE_DAYS } from '../../contracts/constants';
import { DAY } from '../../contracts/logic';
import { PrismaService } from '../../database/prisma.service';
import type { Tx } from '../../database/prisma.service';
import { SESSION_MAX_MS } from './sessions.service';

/** How long a name and an email are kept of someone who is in no club: since they left the last one or signed in. */
const UNUSED_ACCOUNT_DAYS = 30;
/** How long a club keeps the address of somebody who never answered its invitation. */
const UNANSWERED_INVITATION_DAYS = 90;
/** How long the choice of a time for a rehearsal is kept after the last of the times has begun and none was set. */
const PASSED_POLL_DAYS = 7;

/**
 * Deletes what nobody uses any more: expired sessions, clubs, accounts and invitations, requests to join, old club history,
 * times to choose from that have all passed, and the notes on answers to rehearsals that are long over.
 */
@Injectable()
export class AccountCleanupService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly log = new Logger('Identity');
  private purgeTimer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    const purge = () => {
      this.purge().catch((error: unknown) =>
        this.log.error(
          'Purge failed',
          error instanceof Error ? error.stack : String(error),
        ),
      );
    };
    purge();
    this.purgeTimer = setInterval(purge, DAY).unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.purgeTimer);
  }

  async purge(now = Date.now()): Promise<void> {
    const daysAgo = (days: number) => new Date(now - days * DAY);
    const clubs = await this.prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lte: new Date(now) } },
            { createdAt: { lte: new Date(now - SESSION_MAX_MS) } },
          ],
        },
      });
      const clubs = await deleteUnusedClubs(tx, daysAgo(UNUSED_CLUB_DAYS));
      // The person can ask again some hours before this: askAgainAt in common/join-requests.ts.
      await tx.joinRequest.deleteMany({
        where: {
          OR: [
            { createdAt: { lte: daysAgo(LIMITS.joinRequestDays) } },
            { declinedAt: { lte: daysAgo(LIMITS.declinedRequestDays) } },
          ],
        },
      });
      await deleteUnusedAccounts(tx, daysAgo(UNUSED_ACCOUNT_DAYS));
      await deleteOldInvitations(tx, daysAgo(UNANSWERED_INVITATION_DAYS));
      await tx.clubEvent.deleteMany({
        where: { createdAt: { lt: daysAgo(HISTORY.days) } },
      });
      await tx.rehearsalReply.updateMany({
        where: {
          note: { not: '' },
          rehearsal: { endsAt: { lt: daysAgo(REPLY_NOTE_DAYS) } },
        },
        data: { note: '' },
      });
      await tx.rehearsalPoll.deleteMany({
        where: {
          OR: [
            { rehearsal: { endsAt: { lt: new Date(now) } } },
            {
              rehearsalId: null,
              times: { none: { startsAt: { gte: daysAgo(PASSED_POLL_DAYS) } } },
            },
          ],
        },
      });
      return clubs;
    });
    for (const targetId of clubs) logSecurity('club-deleted', { targetId });
  }
}

/**
 * Clubs that somebody tried out and left: only one person ever signed in, there is no show, and that person has not
 * signed in since and is signed in nowhere. A club that may use the AI stays: whoever runs the server chose it.
 */
async function deleteUnusedClubs(tx: Tx, since: Date): Promise<string[]> {
  const quiet = await tx.workspace.findMany({
    where: {
      aiAllowed: false,
      createdAt: { lt: since },
      spaces: { none: {} },
      members: {
        none: {
          user: {
            OR: [{ lastLoginAt: { gte: since } }, { sessions: { some: {} } }],
          },
        },
      },
    },
    select: {
      id: true,
      _count: { select: { members: { where: { userId: { not: null } } } } },
    },
  });
  const ids = quiet.filter((c) => c._count.members === 1).map((c) => c.id);
  await tx.workspace.deleteMany({ where: { id: { in: ids } } });
  return ids;
}

async function deleteOldInvitations(tx: Tx, since: Date): Promise<void> {
  await tx.member.deleteMany({
    where: {
      userId: null,
      createdAt: { lt: since },
      // Whoever is in a show stays on its songs, also in one that is over.
      spaces: { none: {} },
      // A club from `yarn club:create` waits for its first admin as long as it takes.
      workspace: { members: { some: { userId: { not: null } } } },
    },
  });
}

/** Their sessions go with them, and their names go from the history of the clubs they were in. */
async function deleteUnusedAccounts(tx: Tx, since: Date): Promise<void> {
  const unused = await tx.user.findMany({
    where: {
      memberships: { none: {} },
      // A club may still say yes to them, or has just said no.
      joinRequests: { none: {} },
      lastLoginAt: { lt: since },
    },
    select: { id: true },
  });
  const ids = unused.map((u) => u.id);
  await tx.clubEvent.updateMany({
    where: { actorId: { in: ids } },
    data: { actorId: null, actorName: FORMER_MEMBER },
  });
  await tx.clubEvent.updateMany({
    where: { subjectId: { in: ids } },
    data: { subjectId: null, subject: null },
  });
  await tx.user.deleteMany({ where: { id: { in: ids } } });
}
