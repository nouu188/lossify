import { Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import { answerRequestsSchema } from '../../contracts/api';
import type {
  AnsweredRequestsDto,
  AnswerRequestsInput,
  JoinRequestDto,
} from '../../contracts/api';
import { JoinRequestsService } from './join-requests.service';

/** For club admins: who asks to join, and the answer. */
@Controller('workspaces/:workspaceId/join-requests')
export class JoinRequestsController {
  constructor(private readonly requests: JoinRequestsService) {}

  @Get()
  list(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<JoinRequestDto[]> {
    return this.requests.list(viewer.userId, workspaceId);
  }

  @Post('answer')
  @HttpCode(200)
  answer(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(answerRequestsSchema) body: AnswerRequestsInput,
  ): Promise<AnsweredRequestsDto> {
    return this.requests.answer(ctx, workspaceId, body);
  }
}

/** The caller's own request. They send it with POST /join/:code/request. */
@Controller('me/join-requests/:requestId')
export class MyJoinRequestsController {
  constructor(private readonly requests: JoinRequestsService) {}

  @Delete()
  @HttpCode(204)
  withdraw(
    @IdParam('requestId') requestId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.requests.withdraw(ctx, requestId);
  }
}
