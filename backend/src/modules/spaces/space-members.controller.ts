import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  addSpaceMembersSchema,
  takeBackSchema,
  undoSchema,
  updateSpaceMemberSchema,
} from '../../contracts/api';
import type {
  AddSpaceMembersInput,
  AddSpaceMembersResultDto,
  MemberImpactDto,
  RemoveSpaceMemberResultDto,
  RestoreSpaceMemberResultDto,
  SpaceMemberDto,
  TakeBackInput,
  TakeBackResultDto,
  UndoInput,
  UpdateSpaceMemberInput,
} from '../../contracts/api';
import { SpaceMembersService } from './space-members.service';

@Controller('spaces/:spaceId/members')
export class SpaceMembersController {
  constructor(private readonly people: SpaceMembersService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<SpaceMemberDto[]> {
    return this.people.list(viewer.userId, spaceId);
  }

  @Post()
  @HttpCode(201)
  add(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(addSpaceMembersSchema) body: AddSpaceMembersInput,
  ): Promise<AddSpaceMembersResultDto> {
    return this.people.add(ctx, spaceId, body);
  }

  @Post('take-back')
  @HttpCode(200)
  takeBack(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(takeBackSchema) body: TakeBackInput,
  ): Promise<TakeBackResultDto> {
    return this.people.takeBack(ctx, spaceId, body);
  }

  @Get(':memberId/impact')
  impact(
    @IdParam('spaceId') spaceId: string,
    @IdParam('memberId') memberId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<MemberImpactDto> {
    return this.people.impact(viewer.userId, spaceId, memberId);
  }

  @Patch(':memberId')
  update(
    @IdParam('spaceId') spaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateSpaceMemberSchema) body: UpdateSpaceMemberInput,
  ): Promise<SpaceMemberDto> {
    return this.people.update(ctx, spaceId, memberId, body);
  }

  @Delete(':memberId')
  remove(
    @IdParam('spaceId') spaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<RemoveSpaceMemberResultDto> {
    return this.people.remove(ctx, spaceId, memberId);
  }

  @Post(':memberId/restore')
  @HttpCode(200)
  restore(
    @IdParam('spaceId') spaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
    @Body$(undoSchema) body: UndoInput,
  ): Promise<RestoreSpaceMemberResultDto> {
    return this.people.restore(ctx, spaceId, memberId, body);
  }
}
