import { Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public, Ctx, OptionalViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$ } from '../../common/zod.pipe';
import { askToJoinSchema } from '../../contracts/api';
import type {
  AskToJoinInput,
  JoinPreviewDto,
  MembershipDto,
} from '../../contracts/api';
import { HOUR } from '../../contracts/logic';
import { JoinRequestsService } from './join-requests.service';
import { WorkspacesService } from './workspaces.service';

@Controller('join/:code')
export class JoinController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly requests: JoinRequestsService,
  ) {}

  @Get()
  @Public()
  preview(
    @Param('code') code: string,
    @OptionalViewer() viewer: Viewer | null,
  ): Promise<JoinPreviewDto> {
    return this.workspaces.preview(code, viewer);
  }

  /**
   * 201 when the caller joins (or claims a pending invite), 200 when they were already in the club. Joining and
   * leaving in a loop is somebody playing with the club's history: ten times an hour for each person is plenty.
   */
  @Throttle({ default: { ttl: HOUR, limit: 10, blockDuration: 0 } })
  @Post()
  async join(
    @Param('code') code: string,
    @Ctx() ctx: RequestContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MembershipDto> {
    const { created, membership } = await this.workspaces.join(ctx, code);
    res.status(created ? 201 : 200);
    return membership;
  }

  /** Only with the code of a link for asking to join. Club admins answer on the page of the members. */
  @Throttle({ default: { ttl: HOUR, limit: 10, blockDuration: 0 } })
  @Post('request')
  @HttpCode(200)
  ask(
    @Param('code') code: string,
    @Ctx() ctx: RequestContext,
    @Body$(askToJoinSchema) body: AskToJoinInput,
  ): Promise<JoinPreviewDto> {
    return this.requests.ask(ctx, code, body);
  }
}
