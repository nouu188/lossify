import { Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import { IdParam } from '../../common/zod.pipe';
import type { MembershipDto } from '../../contracts/api';
import { InvitationsService } from './invitations.service';

/** The answer to an invitation by email. GET /me lists those that wait. */
@Controller('me/invitations/:invitationId')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('accept')
  @HttpCode(200)
  accept(
    @IdParam('invitationId') invitationId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<MembershipDto> {
    return this.invitations.accept(ctx, invitationId);
  }

  @Delete()
  @HttpCode(204)
  decline(
    @IdParam('invitationId') invitationId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.invitations.decline(ctx, invitationId);
  }
}
