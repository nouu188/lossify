import { Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import { IdParam } from '../../common/zod.pipe';
import type { AskLinkDto } from '../../contracts/api';
import { AskLinkService } from './ask-link.service';

/** WorkspaceDto.ask shows it. */
@Controller('workspaces/:workspaceId/ask-link')
export class AskLinkController {
  constructor(private readonly askLink: AskLinkService) {}

  @Post()
  @HttpCode(200)
  turnOn(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<AskLinkDto> {
    return this.askLink.turnOn(ctx, workspaceId);
  }

  @Post('renew')
  @HttpCode(200)
  renew(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<AskLinkDto> {
    return this.askLink.renew(ctx, workspaceId);
  }

  @Delete()
  @HttpCode(204)
  turnOff(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.askLink.turnOff(ctx, workspaceId);
  }
}
