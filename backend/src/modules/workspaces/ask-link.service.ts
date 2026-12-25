import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../../common/access.service';
import { recordEvent } from '../../common/club-history';
import type { RequestContext } from '../../common/request-context';
import { logSecurity } from '../../common/security-log';
import type { AskLinkDto } from '../../contracts/api';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeHub } from '../realtime/realtime.hub';

/** The link for public posts, with which people can only ask to join. It belongs to club admins alone. */
@Injectable()
export class AskLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly hub: RealtimeHub,
  ) {}

  /** The code it had before comes back: posts that are out there work again. */
  async turnOn(ctx: RequestContext, workspaceId: string): Promise<AskLinkDto> {
    await this.access.workspaceAdmin(ctx.viewer.userId, workspaceId);
    const { code, wasOff } = await this.prisma.$transaction(async (tx) => {
      const { askCode, askOpen } = await tx.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      const code = askCode ?? newCode();
      if (askOpen) return { code, wasOff: false };
      await tx.workspace.update({
        where: { id: workspaceId },
        data: { askCode: code, askOpen: true },
      });
      const actor = ctx.viewer;
      await recordEvent(tx, { workspaceId, kind: 'ask-link-on', actor });
      return { code, wasOff: true };
    });
    if (wasOff) this.changed(ctx, workspaceId);
    return { code, open: true };
  }

  /** The old one stops working at once. Whoever has asked with it stays on the list. */
  async renew(ctx: RequestContext, workspaceId: string): Promise<AskLinkDto> {
    await this.access.workspaceAdmin(ctx.viewer.userId, workspaceId);
    const code = newCode();
    await this.prisma.$transaction(async (tx) => {
      const { askCode } = await tx.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
      });
      await tx.workspace.update({
        where: { id: workspaceId },
        data: { askCode: code, askOpen: true },
      });
      await recordEvent(tx, {
        workspaceId,
        kind: askCode ? 'ask-link-reset' : 'ask-link-on',
        actor: ctx.viewer,
      });
    });
    this.changed(ctx, workspaceId);
    return { code, open: true };
  }

  async turnOff(ctx: RequestContext, workspaceId: string): Promise<void> {
    await this.access.workspaceAdmin(ctx.viewer.userId, workspaceId);
    const wasOn = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.workspace.updateMany({
        where: { id: workspaceId, askOpen: true },
        data: { askOpen: false },
      });
      if (count === 0) return false;
      const actor = ctx.viewer;
      await recordEvent(tx, { workspaceId, kind: 'ask-link-off', actor });
      return true;
    });
    if (wasOn) this.changed(ctx, workspaceId);
  }

  private changed(ctx: RequestContext, workspaceId: string): void {
    this.hub.publish({
      workspaceId,
      entity: 'workspace',
      action: 'updated',
      origin: ctx.clientId,
    });
    logSecurity('invite-changed', {
      userId: ctx.viewer.userId,
      targetId: workspaceId,
      traceId: ctx.traceId,
    });
  }
}

const newCode = (): string => randomBytes(16).toString('base64url');
