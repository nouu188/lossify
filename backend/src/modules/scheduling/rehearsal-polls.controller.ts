import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Ctx, CurrentViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  answerPollSchema,
  setTimeSchema,
  startPollSchema,
  suggestTimeSchema,
  updatePollSchema,
} from '../../contracts/api';
import type {
  AnswerPollInput,
  RehearsalPollDto,
  SetTimeInput,
  SetTimeResultDto,
  StartPollInput,
  SuggestTimeInput,
  UpdatePollInput,
} from '../../contracts/api';
import { RehearsalPollsService } from './rehearsal-polls.service';

/** Choosing the time of a rehearsal together. Three more routes, about one that is set, are in RehearsalsController. */
@Controller('spaces/:spaceId/rehearsal-polls')
export class RehearsalPollsController {
  constructor(private readonly polls: RehearsalPollsService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<RehearsalPollDto[]> {
    return this.polls.list(viewer.userId, spaceId);
  }

  @Post()
  start(
    @IdParam('spaceId') spaceId: string,
    @Body$(startPollSchema) body: StartPollInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.start(ctx.viewer.userId, spaceId, body, ctx);
  }

  @Put(':pollId')
  update(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @Body$(updatePollSchema) body: UpdatePollInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.update(ctx.viewer.userId, spaceId, pollId, body, ctx);
  }

  @Delete(':pollId')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.polls.cancel(ctx.viewer.userId, spaceId, pollId, ctx);
  }

  @Put(':pollId/answers/:memberId')
  answer(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @IdParam('memberId') memberId: string,
    @Body$(answerPollSchema) body: AnswerPollInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.answer(
      ctx.viewer.userId,
      spaceId,
      pollId,
      memberId,
      body,
      ctx,
    );
  }

  @Post(':pollId/times')
  @HttpCode(HttpStatus.OK)
  suggest(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @Body$(suggestTimeSchema) body: SuggestTimeInput,
    @Ctx() ctx: RequestContext,
  ): Promise<RehearsalPollDto> {
    return this.polls.suggest(ctx.viewer.userId, spaceId, pollId, body, ctx);
  }

  @Delete(':pollId/times/:timeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeTime(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @IdParam('timeId') timeId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.polls.removeTime(
      ctx.viewer.userId,
      spaceId,
      pollId,
      timeId,
      ctx,
    );
  }

  @Post(':pollId/set')
  @HttpCode(HttpStatus.OK)
  set(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @Body$(setTimeSchema) body: SetTimeInput,
    @Ctx() ctx: RequestContext,
  ): Promise<SetTimeResultDto> {
    return this.polls.set(ctx.viewer.userId, spaceId, pollId, body, ctx);
  }

  @Post(':pollId/keep')
  @HttpCode(HttpStatus.NO_CONTENT)
  keep(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pollId') pollId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.polls.keep(ctx.viewer.userId, spaceId, pollId, ctx);
  }
}
