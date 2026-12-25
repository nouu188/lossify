import { Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Ctx, CurrentViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam, Query$ } from '../../common/zod.pipe';
import { createWorkspaceSchema, historyQuerySchema } from '../../contracts/api';
import type {
  ClubHistoryDto,
  CreateWorkspaceInput,
  HistoryQuery,
  MembershipDto,
} from '../../contracts/api';
import { HOUR } from '../../contracts/logic';
import { ClubsService } from './clubs.service';
import { HistoryService } from './history.service';

/** A club as a whole: it starts, it ends, and what happened in between. */
@Controller('workspaces')
export class ClubsController {
  constructor(
    private readonly clubs: ClubsService,
    private readonly history: HistoryService,
  ) {}

  /** Five tries an hour for each person. The next one is free an hour after the first. */
  @Throttle({ default: { ttl: HOUR, limit: 5, blockDuration: 0 } })
  @Post()
  @HttpCode(201)
  start(
    @Ctx() ctx: RequestContext,
    @Body$(createWorkspaceSchema) body: CreateWorkspaceInput,
  ): Promise<MembershipDto> {
    return this.clubs.start(ctx, body);
  }

  @Delete(':workspaceId')
  @HttpCode(204)
  remove(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.clubs.remove(ctx, workspaceId);
  }

  @Get(':workspaceId/history')
  list(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(historyQuerySchema) query: HistoryQuery,
  ): Promise<ClubHistoryDto> {
    return this.history.list(viewer.userId, workspaceId, query);
  }
}
