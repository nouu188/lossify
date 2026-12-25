import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam, Query$ } from '../../common/zod.pipe';
import {
  addMembersByEmailSchema,
  namePartsSchema,
  partNamesQuerySchema,
  takeBackSchema,
  updateMemberSchema,
  updateWorkspaceSchema,
} from '../../contracts/api';
import type {
  AddMembersByEmailInput,
  AddMembersResultDto,
  InviteDto,
  ListedMemberDto,
  MemberDto,
  NamedPartsDto,
  NamePartsInput,
  PartNameDto,
  PartNamesQuery,
  TakeBackInput,
  TakeBackResultDto,
  UpdateMemberInput,
  UpdateWorkspaceInput,
  WorkspaceDto,
} from '../../contracts/api';
import { HOUR } from '../../contracts/logic';
import { MembersService } from './members.service';
import { PartNamesService } from './part-names.service';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces/:workspaceId')
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly members: MembersService,
    private readonly partNames: PartNamesService,
  ) {}

  @Get()
  get(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<WorkspaceDto> {
    return this.workspaces.get(viewer.userId, workspaceId);
  }

  @Patch()
  update(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateWorkspaceSchema) body: UpdateWorkspaceInput,
  ): Promise<WorkspaceDto> {
    return this.workspaces.update(ctx, workspaceId, body);
  }

  @Get('parts/names')
  previewPartNames(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(partNamesQuerySchema) { language }: PartNamesQuery,
  ): Promise<PartNameDto[]> {
    return this.partNames.preview(viewer.userId, workspaceId, language);
  }

  @Post('parts/names')
  @HttpCode(200)
  nameParts(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(namePartsSchema) body: NamePartsInput,
  ): Promise<NamedPartsDto> {
    return this.partNames.rename(ctx, workspaceId, body);
  }

  @Post('invite-link')
  createInvite(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<InviteDto> {
    return this.workspaces.createInvite(ctx, workspaceId);
  }

  @Delete('invite-link')
  @HttpCode(204)
  revokeInvite(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.workspaces.revokeInvite(ctx, workspaceId);
  }

  @Get('members')
  listMembers(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<ListedMemberDto[]> {
    return this.members.list(viewer.userId, workspaceId);
  }

  /** One request holds LIMITS.emailsPerRequest addresses. The limit stops scripts that invite somebody again and again. */
  @Throttle({ default: { ttl: HOUR, limit: 60, blockDuration: 0 } })
  @Post('members')
  @HttpCode(201)
  addMembers(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(addMembersByEmailSchema) body: AddMembersByEmailInput,
  ): Promise<AddMembersResultDto> {
    return this.members.addByEmail(ctx, workspaceId, body);
  }

  @Post('invitations/take-back')
  @HttpCode(200)
  takeBackInvitations(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(takeBackSchema) body: TakeBackInput,
  ): Promise<TakeBackResultDto> {
    return this.members.takeBackInvitations(ctx, workspaceId, body);
  }

  @Patch('members/:memberId')
  updateMember(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateMemberSchema) body: UpdateMemberInput,
  ): Promise<MemberDto> {
    return this.members.update(ctx, workspaceId, memberId, body);
  }

  @Delete('members/:memberId')
  @HttpCode(204)
  removeMember(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('memberId') memberId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.members.remove(ctx, workspaceId, memberId);
  }
}
