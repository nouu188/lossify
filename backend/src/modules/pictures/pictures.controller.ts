import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import {
  addPicturesSchema,
  hidePictureSchema,
  removePictureSchema,
  renameAlbumSchema,
  undoSchema,
} from '../../contracts/api';
import type {
  AddPicturesParsed,
  FolderViewDto,
  HidePictureInput,
  PictureAlbumDto,
  PicturesChangedDto,
  RemovePictureInput,
  RenameAlbumInput,
  ShowPicturesDto,
  UndoInput,
} from '../../contracts/api';
import { PicturesService } from './pictures.service';

/** Each may be five questions to Google. */
const LOOK_LIMIT = { default: { ttl: 60_000, limit: 120 } };

@Controller('spaces/:spaceId/pictures')
export class PicturesController {
  constructor(private readonly pictures: PicturesService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<ShowPicturesDto> {
    return this.pictures.list(viewer.userId, spaceId);
  }

  @Post()
  @HttpCode(201)
  add(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(addPicturesSchema) body: AddPicturesParsed,
  ): Promise<PicturesChangedDto> {
    return this.pictures.add(ctx, spaceId, body);
  }

  @Post('undo')
  @HttpCode(204)
  undo(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(undoSchema) body: UndoInput,
  ): Promise<void> {
    return this.pictures.undoChange(ctx, spaceId, body);
  }

  @Post('hide')
  @HttpCode(204)
  hide(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(hidePictureSchema) body: HidePictureInput,
  ): Promise<void> {
    return this.pictures.hide(ctx, spaceId, body);
  }

  @Patch(':albumId')
  rename(
    @IdParam('spaceId') spaceId: string,
    @IdParam('albumId') albumId: string,
    @Ctx() ctx: RequestContext,
    @Body$(renameAlbumSchema) body: RenameAlbumInput,
  ): Promise<PictureAlbumDto> {
    return this.pictures.rename(ctx, spaceId, albumId, body);
  }

  @Delete(':albumId')
  remove(
    @IdParam('spaceId') spaceId: string,
    @IdParam('albumId') albumId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<PicturesChangedDto> {
    return this.pictures.remove(ctx, spaceId, albumId);
  }

  @Post(':albumId/remove')
  @HttpCode(200)
  removePicture(
    @IdParam('spaceId') spaceId: string,
    @IdParam('albumId') albumId: string,
    @Ctx() ctx: RequestContext,
    @Body$(removePictureSchema) body: RemovePictureInput,
  ): Promise<PicturesChangedDto> {
    return this.pictures.removePicture(ctx, spaceId, albumId, body);
  }

  @Get(':albumId/files')
  @Throttle(LOOK_LIMIT)
  files(
    @IdParam('spaceId') spaceId: string,
    @IdParam('albumId') albumId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<FolderViewDto> {
    return this.pictures.files(viewer.userId, spaceId, albumId);
  }
}
