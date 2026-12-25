import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Body$, IdParam, Query$ } from '../../common/zod.pipe';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import {
  agreeFreeTimeSchema,
  changeFreeTimeSchema,
  rangeQuerySchema,
  undoSchema,
} from '../../contracts/api';
import type {
  AgreeFreeTimeInput,
  ChangeFreeTimeInput,
  FreeTimeDto,
  PutBackFreeTimeResultDto,
  RangeQuery,
  SpaceAvailabilityDto,
  UndoInput,
} from '../../contracts/api';
import { AvailabilityService } from './availability.service';

/** The free time of one person in a club: their own, or that of somebody they may fill it in for (AccessService.freeTimeOf). */
@Controller('workspaces/:workspaceId')
export class FreeTimeController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get('members/:memberId/availability')
  list(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Query$(rangeQuerySchema) query: RangeQuery,
    @Ctx() ctx: RequestContext,
  ): Promise<FreeTimeDto> {
    return this.availability.slots(
      ctx.viewer.userId,
      workspaceId,
      memberId,
      query,
    );
  }

  @Post('members/:memberId/availability/changes')
  @HttpCode(HttpStatus.NO_CONTENT)
  change(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Body$(changeFreeTimeSchema) body: ChangeFreeTimeInput,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.availability.change(
      ctx.viewer.userId,
      workspaceId,
      memberId,
      body,
      ctx,
    );
  }

  @Post('members/:memberId/availability/put-back')
  @HttpCode(HttpStatus.OK)
  putBack(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<PutBackFreeTimeResultDto> {
    return this.availability.putBack(
      ctx.viewer.userId,
      workspaceId,
      memberId,
      ctx,
    );
  }

  @Post('members/:memberId/availability/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  restore(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Body$(undoSchema) body: UndoInput,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.availability.restore(
      ctx.viewer.userId,
      workspaceId,
      memberId,
      body,
      ctx,
    );
  }

  /** Without a person in the address: nobody agrees for somebody else. */
  @Post('availability/agree')
  @HttpCode(HttpStatus.NO_CONTENT)
  agree(
    @IdParam('workspaceId') workspaceId: string,
    @Body$(agreeFreeTimeSchema) body: AgreeFreeTimeInput,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.availability.agree(ctx.viewer.userId, workspaceId, body, ctx);
  }
}

/** Managers' view of every show member's free time. */
@Controller('spaces/:spaceId/availability')
export class SpaceAvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @Query$(rangeQuerySchema) query: RangeQuery,
    @Ctx() ctx: RequestContext,
  ): Promise<SpaceAvailabilityDto> {
    return this.availability.spaceSlots(ctx.viewer.userId, spaceId, query);
  }
}
