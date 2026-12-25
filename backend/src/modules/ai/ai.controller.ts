import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Ctx, CurrentViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  reportAiMessageSchema,
  startAiRunSchema,
  updateMyAiSchema,
} from '../../contracts/ai';
import type {
  AiHistoryDto,
  AiProposalDto,
  AiReportDto,
  AiStatusDto,
  ReportAiMessageInput,
  StartAiRunInput,
  UpdateMyAiInput,
} from '../../contracts/ai';
import { AiChatsService } from './ai-chats.service';
import { AiProposalsService } from './ai-proposals.service';
import { AiRunsService } from './ai-runs.service';
import { AiSettingsService } from './ai-settings.service';

/** Shorter than the idle limits of proxies. */
const PING_MS = 15_000;

@Controller('workspaces/:workspaceId/ai')
export class AiController {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly runs: AiRunsService,
    private readonly chats: AiChatsService,
    private readonly proposals: AiProposalsService,
  ) {}

  @Get()
  status(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<AiStatusDto> {
    return this.settings.status(viewer.userId, workspaceId);
  }

  @Put('me')
  updateMine(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Body$(updateMyAiSchema) body: UpdateMyAiInput,
  ): Promise<AiStatusDto> {
    return this.settings.updateMine(viewer.userId, workspaceId, body);
  }

  /**
   * Answers with an event stream of AiRunEvent. Written by hand because Nest's @Sse cannot send comments.
   * Whatever prepare() refuses is thrown before the first byte and becomes problem+json as usual.
   */
  @Post('runs')
  async run(
    @IdParam('workspaceId') workspaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(startAiRunSchema) body: StartAiRunInput,
    @Res() res: Response,
  ): Promise<void> {
    const run = await this.runs.prepare(ctx, workspaceId, body);
    res.on('close', run.stop);
    if (res.destroyed) run.stop();
    res.status(200).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const ping = setInterval(() => res.write(': ping\n\n'), PING_MS);
    try {
      await run.execute((event) => {
        if (!res.destroyed) res.write(`data: ${JSON.stringify(event)}\n\n`);
      });
    } finally {
      clearInterval(ping);
      res.end();
    }
  }

  /** Sent by hand: Nest answers null with an empty body, which is not JSON. */
  @Get('conversation')
  async conversation(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Res() res: Response,
  ): Promise<void> {
    res.json(await this.chats.latest(viewer.userId, workspaceId));
  }

  @Get('history')
  @Header('Content-Disposition', 'attachment; filename="lossify-ai-chats.json"')
  history(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<AiHistoryDto> {
    return this.chats.history(viewer.userId, workspaceId);
  }

  @Delete('history')
  @HttpCode(204)
  deleteHistory(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<void> {
    return this.chats.deleteHistory(viewer.userId, workspaceId);
  }

  @Post('proposals/:proposalId/apply')
  @HttpCode(200)
  apply(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('proposalId') proposalId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<AiProposalDto> {
    return this.proposals.apply(ctx, workspaceId, proposalId);
  }

  @Post('proposals/:proposalId/discard')
  @HttpCode(200)
  discard(
    @IdParam('workspaceId') workspaceId: string,
    @IdParam('proposalId') proposalId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<AiProposalDto> {
    return this.proposals.discard(viewer.userId, workspaceId, proposalId);
  }

  @Post('reports')
  @HttpCode(204)
  report(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Body$(reportAiMessageSchema) body: ReportAiMessageInput,
  ): Promise<void> {
    return this.chats.report(viewer.userId, workspaceId, body);
  }

  @Get('reports')
  reports(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<AiReportDto[]> {
    return this.chats.reports(viewer.userId, workspaceId);
  }
}
