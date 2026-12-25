import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Ctx, CurrentViewer } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  createSongSchema,
  setCuesSchema,
  undoSchema,
  updateMySongSchema,
  updateSongSchema,
} from '../../contracts/api';
import type {
  CreateSongInput,
  CreateSongResultDto,
  DeleteSongResultDto,
  SetCuesInput,
  SongDto,
  UndoInput,
  UpdateMySongInput,
  UpdateSongInput,
} from '../../contracts/api';
import { SongsService } from './songs.service';

@Controller('spaces/:spaceId/songs')
export class SongsController {
  constructor(private readonly songs: SongsService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<SongDto[]> {
    return this.songs.list(viewer.userId, spaceId);
  }

  @Post()
  create(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(createSongSchema) body: CreateSongInput,
  ): Promise<CreateSongResultDto> {
    return this.songs.create(ctx, spaceId, body);
  }

  @Put(':songId')
  update(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateSongSchema) body: UpdateSongInput,
  ): Promise<SongDto> {
    return this.songs.update(ctx, spaceId, songId, body);
  }

  @Patch(':songId/me')
  updateMine(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
    @Body$(updateMySongSchema) body: UpdateMySongInput,
  ): Promise<SongDto> {
    return this.songs.updateMine(ctx, spaceId, songId, body);
  }

  @Put(':songId/cues')
  setCues(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
    @Body$(setCuesSchema) body: SetCuesInput,
  ): Promise<SongDto> {
    return this.songs.setCues(ctx, spaceId, songId, body);
  }

  @Delete(':songId')
  remove(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<DeleteSongResultDto> {
    return this.songs.remove(ctx, spaceId, songId);
  }

  @Post(':songId/restore')
  @HttpCode(200)
  restore(
    @IdParam('spaceId') spaceId: string,
    @IdParam('songId') songId: string,
    @Ctx() ctx: RequestContext,
    @Body$(undoSchema) body: UndoInput,
  ): Promise<SongDto> {
    return this.songs.restore(ctx, spaceId, songId, body);
  }
}
