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
  chooseAgainSchema,
  createRehearsalSchema,
  replyRehearsalSchema,
  suggestTimeSchema,
  undoSchema,
  updateRehearsalSchema,
} from '../../contracts/api';
import type {
  ChooseAgainInput,
  CreateRehearsalInput,
  RehearsalDto,
  RehearsalPollDto,
  RehearsalWriteResultDto,
  ReplyRehearsalInput,
  SetReplyResultDto,
  SuggestTimeInput,
  UndoInput,
  UnsetTimeResultDto,
  UpdateRehearsalInput,
} from '../../contracts/api';
import { RehearsalPollsService } from './rehearsal-polls.service';
import { RehearsalsService } from './rehearsals.service';

@Controller('spaces/:spaceId/rehearsals')
export class RehearsalsController {
  constructor(
    private readonly rehearsals: RehearsalsService,
    private readonly polls: RehearsalPollsService,
  ) {}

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

  @Put(':rehearsalId/poll')
  chooseAgain(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Body$(chooseAgainSchema) body: ChooseAgainInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.chooseAgain(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      body,
      ctx,
    );
  }

  @Post(':rehearsalId/times')
  @HttpCode(HttpStatus.OK)
  suggestOther(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Body$(suggestTimeSchema) body: SuggestTimeInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.suggestOther(
      ctx.viewer.userId,
      spaceId,
      rehearsalId,
      body,
      ctx,
    );
  }

  @Post(':rehearsalId/unset')
  @HttpCode(HttpStatus.OK)
  unset(
    @IdParam('spaceId') spaceId: string,
    @IdParam('rehearsalId') rehearsalId: string,
    @Body$(undoSchema) body: UndoInput,
    @Ctx() ctx: RequestContext,
  ): Promise<UnsetTimeResultDto> {
    return this.polls.unset(ctx.viewer.userId, spaceId, rehearsalId, body, ctx);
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
