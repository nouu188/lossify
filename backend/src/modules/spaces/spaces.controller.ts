import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import { createSpaceSchema, updateSpaceSchema } from '../../contracts/api';
import type {
  CreateSpaceInput,
  SpaceDto,
  SpaceSummaryDto,
  UpdateSpaceInput,
} from '../../contracts/api';
import { SpacesService } from './spaces.service';

@Controller()
export class SpacesController {
  constructor(private readonly spaces: SpacesService) {}

  @Get('workspaces/:workspaceId/spaces')
  list(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<SpaceSummaryDto[]> {
    return this.spaces.list(viewer.userId, workspaceId);
  }

  @Post('workspaces/:workspaceId/spaces')
  @HttpCode(201)
  create(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(createSpaceSchema) body: CreateSpaceInput,
  ): Promise<SpaceDto> {
    return this.spaces.create(ctx, workspaceId, body);
  }

  @Get('spaces/:spaceId')
  get(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<SpaceDto> {
    return this.spaces.get(viewer.userId, spaceId);
  }

  @Patch('spaces/:spaceId')
  update(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateSpaceSchema) body: UpdateSpaceInput,
  ): Promise<SpaceDto> {
    return this.spaces.update(ctx, spaceId, body);
  }

  @Delete('spaces/:spaceId')
  @HttpCode(204)
  remove(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.spaces.remove(ctx, spaceId);
  }
}
