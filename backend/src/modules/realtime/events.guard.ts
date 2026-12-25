import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessService } from '../../common/access.service';
import { AppError } from '../../common/app-error';
import type { Viewer } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { eventsQuerySchema } from '../../contracts/api';
import type { EventsQuery } from '../../contracts/api';
import { isOverForAdmins } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeHub } from './realtime.hub';
import type { StreamViewer } from './realtime.hub';

const query = new ZodPipe(eventsQuerySchema, 'query');

/**
 * Who asks for live updates, and what they may hear. In a guard, because Nest opens the stream before it calls the route: a
 * refusal in there reaches the page as an open connection that says nothing.
 */
@Injectable()
export class EventsGuard implements CanActivate {
  constructor(
    private readonly hub: RealtimeHub,
    private readonly access: AccessService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<EventsRequest>();
    const { workspaceId, tab } = query.transform(req.query) as EventsQuery;
    const viewer = req.viewer as Viewer; // SessionGuard has let them in
    const { member, isAdmin } = await this.access.workspace(
      viewer.userId,
      workspaceId,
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
    this.hub.assertFree(member.id);
    req.streamViewer = {
      workspaceId,
      memberId: member.id,
      isWorkspaceAdmin: isAdmin,
      managedSpaceIds: new Set(managed.map((r) => r.spaceId)),
      spaceIds: new Set(rows.map((r) => r.spaceId)),
      tab,
      sessionId: session.id,
      sessionEndsAt: session.expiresAt,
    };
    return true;
  }
}

export type EventsRequest = Request & { streamViewer?: StreamViewer };
