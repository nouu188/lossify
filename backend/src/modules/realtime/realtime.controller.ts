import { Controller, Query, Sse } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { AccessService } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import { ZodPipe } from '../../common/zod.pipe';
import { CurrentViewer } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { PrismaService } from '../../database/prisma.service';
import { eventsQuerySchema } from '../../contracts/api';
import type { EventsQuery } from '../../contracts/api';
import { isOverForAdmins } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { RealtimeHub } from './realtime.hub';

@Controller('events')
export class RealtimeController {
  constructor(
    private readonly hub: RealtimeHub,
    private readonly access: AccessService,
    private readonly prisma: PrismaService,
  ) {}

  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @Sse()
  async stream(
    @CurrentViewer() viewer: Viewer,
    @Query(new ZodPipe(eventsQuerySchema, 'query')) q: EventsQuery,
  ): Promise<Observable<MessageEvent>> {
    // 404 is returned as problem+json before the stream opens.
    const { member, isAdmin } = await this.access.workspace(
      viewer.userId,
      q.workspaceId,
    );
    const rows = isAdmin
      ? []
      : await this.prisma.spaceMember.findMany({
          where: { memberId: member.id },
          select: {
            spaceId: true,
            role: true,
            space: { select: { eventAt: true } },
          },
        });
    const managed = rows.filter(
      ({ role, space }) =>
        role === 'admin' &&
        !isOverForAdmins(space.eventAt.getTime(), Date.now()),
    );
    // Read last: a session that ends from here on closes the stream through the hub.
    const session = await this.prisma.session.findUnique({
      where: { id: viewer.sessionId },
    });
    if (!session)
      throw new AppError(401, 'auth/session-expired', because('sign-in'));
    return this.hub.stream({
      workspaceId: q.workspaceId,
      memberId: member.id,
      isWorkspaceAdmin: isAdmin,
      managedSpaceIds: new Set(managed.map((r) => r.spaceId)),
      spaceIds: new Set(rows.map((r) => r.spaceId)),
      tab: q.tab,
      sessionId: session.id,
      sessionEndsAt: session.expiresAt,
    });
  }
}
