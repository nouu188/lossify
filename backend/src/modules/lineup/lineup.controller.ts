import { Controller, Delete, HttpCode, Patch, Post } from '@nestjs/common';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  finalizeSongSchema,
  moveSectionSchema,
  moveSongSchema,
  sectionNameSchema,
} from '../../contracts/api';
import type {
  FinalizeSongInput,
  LineupResultDto,
  MoveSectionInput,
  MoveSongInput,
  SectionNameInput,
} from '../../contracts/api';
import { LineupService } from './lineup.service';

@Controller('spaces/:spaceId')
export class LineupController {
  constructor(private readonly lineup: LineupService) {}

  @Post('songs/:songId/finalize')
  @HttpCode(200)
  finalize(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
    @Body$(finalizeSongSchema) body: FinalizeSongInput,
  ): Promise<LineupResultDto> {
    return this.lineup.finalize(ctx, spaceId, songId, body);
  }

  @Post('songs/:songId/unfinalize')
  @HttpCode(200)
  unfinalize(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<LineupResultDto> {
    return this.lineup.unfinalize(ctx, spaceId, songId);
  }

  @Post('lineup/move')
  @HttpCode(200)
  move(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(moveSongSchema) body: MoveSongInput,
  ): Promise<LineupResultDto> {
    return this.lineup.move(ctx, spaceId, body);
  }

  @Post('sections')
  createSection(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(sectionNameSchema) body: SectionNameInput,
  ): Promise<LineupResultDto> {
    return this.lineup.createSection(ctx, spaceId, body.name);
  }

  @Patch('sections/:sectionId')
  renameSection(
    @IdParam('spaceId') spaceId: string,
    @IdParam('sectionId') sectionId: string,
    @Ctx() ctx: RequestContext,
    @Body$(sectionNameSchema) body: SectionNameInput,
  ): Promise<LineupResultDto> {
    return this.lineup.renameSection(ctx, spaceId, sectionId, body.name);
  }

  @Post('sections/:sectionId/move')
  @HttpCode(200)
  moveSection(
    @IdParam('spaceId') spaceId: string,
    @IdParam('sectionId') sectionId: string,
    @Ctx() ctx: RequestContext,
    @Body$(moveSectionSchema) body: MoveSectionInput,
  ): Promise<LineupResultDto> {
    return this.lineup.moveSection(ctx, spaceId, sectionId, body.index);
  }

  @Delete('sections/:sectionId')
  deleteSection(
    @IdParam('spaceId') spaceId: string,
    @IdParam('sectionId') sectionId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<LineupResultDto> {
    return this.lineup.deleteSection(ctx, spaceId, sectionId);
  }
}
