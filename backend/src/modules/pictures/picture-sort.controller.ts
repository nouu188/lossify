import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam, Query$ } from '../../common/zod.pipe';
import {
  decidePictureSchema,
  editSortSchema,
  nextPortionSchema,
  saveSortSchema,
  sortListQuerySchema,
  sortQuerySchema,
  startSortSchema,
} from '../../contracts/api';
import type {
  DecidePictureInput,
  EditSortInput,
  NextPortionInput,
  SaveSortInput,
  SortDto,
  SortListDto,
  SortListQuery,
  SortNamesDto,
  SortNextDto,
  SortQuery,
  SortSavedDto,
  StartSortParsed,
} from '../../contracts/api';
import { HOUR, MINUTE } from '../../contracts/logic';
import { PictureSortService } from './picture-sort.service';

/** Each reads the folders in Google Drive. */
const NAMES_LIMIT = { default: { ttl: MINUTE, limit: 6 } };
const START_LIMIT = { default: { ttl: HOUR, limit: 10, blockDuration: 0 } };
const EDIT_LIMIT = { default: { ttl: HOUR, limit: 30, blockDuration: 0 } };
const NEXT_LIMIT = { default: { ttl: MINUTE, limit: 60 } };
const SAVE_LIMIT = { default: { ttl: MINUTE, limit: 120 } };

/** Stands before PicturesController in the module, or `:albumId` there would take "sort". */
@Controller('spaces/:spaceId/pictures/sort')
export class PictureSortController {
  constructor(private readonly sorts: PictureSortService) {}

  @Get()
  get(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(sortQuerySchema) query: SortQuery,
  ): Promise<SortDto> {
    return this.sorts.get(viewer.userId, spaceId, query);
  }

  @Post()
  @HttpCode(201)
  @Throttle(START_LIMIT)
  start(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(startSortSchema) body: StartSortParsed,
  ): Promise<SortDto> {
    return this.sorts.start(ctx, spaceId, body);
  }

  @Patch()
  @Throttle(EDIT_LIMIT)
  edit(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
    @Body$(editSortSchema) body: EditSortInput,
  ): Promise<SortDto> {
    return this.sorts.edit(ctx, spaceId, body);
  }

  @Delete()
  @HttpCode(204)
  remove(
    @IdParam('spaceId') spaceId: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.sorts.remove(ctx, spaceId);
  }

  @Get('pictures')
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(sortListQuerySchema) { only }: SortListQuery,
  ): Promise<SortListDto> {
    return this.sorts.list(viewer.userId, spaceId, only);
  }

  @Get('names')
  @Throttle(NAMES_LIMIT)
  names(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(sortListQuerySchema) { only }: SortListQuery,
  ): Promise<SortNamesDto> {
    return this.sorts.namesOf(viewer.userId, spaceId, only);
  }

  @Post('decide')
  @HttpCode(204)
  decide(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Body$(decidePictureSchema) body: DecidePictureInput,
  ): Promise<void> {
    return this.sorts.decide(viewer.userId, spaceId, body);
  }

  @Post('next')
  @HttpCode(200)
  @Throttle(NEXT_LIMIT)
  next(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Body$(nextPortionSchema) body: NextPortionInput,
  ): Promise<SortNextDto> {
    return this.sorts.next(viewer.userId, spaceId, body);
  }

  @Put('portions/:portionId')
  @Throttle(SAVE_LIMIT)
  save(
    @IdParam('spaceId') spaceId: string,
    @IdParam('portionId') portionId: string,
    @CurrentViewer() viewer: Viewer,
    @Body$(saveSortSchema) body: SaveSortInput,
  ): Promise<SortSavedDto> {
    return this.sorts.save(viewer.userId, spaceId, portionId, body);
  }
}
