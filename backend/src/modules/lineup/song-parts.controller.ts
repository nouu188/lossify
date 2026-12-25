import { Controller, HttpCode, Post } from '@nestjs/common';
import { Ctx } from '../../common/request-context';
import type { RequestContext } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import { removePartsSchema, undoSchema } from '../../contracts/api';
import type {
  RemovePartsInput,
  RemovePartsResultDto,
  SongDto,
  UndoInput,
} from '../../contracts/api';
import { SongPartsService } from './song-parts.service';

@Controller('spaces/:spaceId/parts')
export class SongPartsController {
  constructor(private readonly songParts: SongPartsService) {}

  @Post('remove')
  @HttpCode(200)
  remove(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(removePartsSchema) body: RemovePartsInput,
  ): Promise<RemovePartsResultDto> {
    return this.songParts.remove(ctx, spaceId, body);
  }

  @Post('restore')
  @HttpCode(200)
  restore(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(undoSchema) body: UndoInput,
  ): Promise<SongDto[]> {
    return this.songParts.restore(ctx, spaceId, body);
  }
}
