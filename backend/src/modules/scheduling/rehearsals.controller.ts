import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Body$ } from '../../common/zod.pipe';
import { IdParam } from '../../common/zod.pipe';
import { Ctx, CurrentViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import {
  createRehearsalSchema,
  replyRehearsalSchema,
  undoSchema,
  updateRehearsalSchema,
} from '../../contracts/api';
import type {
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalWriteResultDto,
  ReplyRehearsalInput,
  SetReplyResultDto,
  UndoInput,
  UpdateRehearsalInput,
} from '../../contracts/api';
import { RehearsalsService } from './rehearsals.service';

@Controller('spaces/:spaceId/rehearsals')
export class RehearsalsController {
  constructor(private readonly rehearsals: RehearsalsService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<RehearsalDto[]> {
    return this.rehearsals.list(viewer.userId, spaceId);
  }

  @Post()
  create(
    @IdParam('spaceId') spaceId: string,
    @Body$(createRehearsalSchema) body: CreateRehearsalInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalWriteResultDto> {
    return this.rehearsals.create(ctx.viewer.userId, spaceId, body, ctx);
  }

  @Put(':rehearsalId')
  update(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Body$(updateRehearsalSchema) body: UpdateRehearsalInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalWriteResultDto> {
    return this.rehearsals.update(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      body,
      ctx,
    );
  }

  @Put(':rehearsalId/me')
  reply(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Body$(replyRehearsalSchema) body: ReplyRehearsalInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalDto> {
    return this.rehearsals.reply(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      body,
      ctx,
    );
  }

  @Delete(':rehearsalId/me/note')
  removeNote(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalDto> {
    return this.rehearsals.removeNote(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      ctx,
    );
  }

  @Put(':rehearsalId/replies/:memberId')
  setReply(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @IdParam('memberId') memberId: string,
    @Body$(replyRehearsalSchema) body: ReplyRehearsalInput,
    @Ctx() ctx: RequestContext,
  ): Promise<SetReplyResultDto> {
    return this.rehearsals.setReply(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      memberId,
      body,
      ctx,
    );
  }

  @Post(':rehearsalId/replies/:memberId/restore')
  @HttpCode(HttpStatus.OK)
  restoreReply(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @IdParam('memberId') memberId: string,
    @Body$(undoSchema) body: UndoInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalDto> {
    return this.rehearsals.restoreReply(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      memberId,
      body,
      ctx,
    );
  }

  @Delete(':rehearsalId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.rehearsals.remove(ctx.viewer.userId, spaceId, rehearsalId, ctx);
  }
}
