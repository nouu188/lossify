import {
  CallHandler,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  Header,
  HttpCode,
  Injectable,
  NestInterceptor,
  Param,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { notFound } from '../../common/app-error';
import { CurrentViewer, Ctx } from '../../common/request-context';
import type { RequestContext, Viewer } from '../../common/request-context';
import { Body$, IdParam } from '../../common/zod.pipe';
import { addBackstageSchema, keepBackstageSchema } from '../../contracts/api';
import type {
  AddBackstageParsed,
  AddedBackstageDto,
  BackstageDto,
  KeepBackstageInput,
} from '../../contracts/api';
import { BACKSTAGE } from '../../contracts/constants';
import { BackstageService } from './backstage.service';

type Sent = Partial<Record<'picture' | 'small', { buffer: Buffer }[]>>;

/** A phone in a full hall can pause for some seconds. One that says nothing for this long has gone. */
export const SILENT_MS = 20_000;

/** While a picture is read, it takes one of the four turns of this person (fair-share.interceptor.ts). */
@Injectable()
class EndsWhenSilent implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    // Nobody listens for it, so Node closes the connection. The page sends the picture again.
    ctx.switchToHttp().getRequest<Request>().setTimeout(SILENT_MS);
    return next.handle();
  }
}

@Controller('spaces/:spaceId/backstage')
export class BackstageController {
  constructor(private readonly backstage: BackstageService) {}

  @Get()
  list(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<BackstageDto> {
    return this.backstage.list(viewer.userId, spaceId);
  }

  /** `:pictureId/:size` has one part more, so they never meet. */
  @Get('zip')
  @Throttle({ default: { ttl: 600_000, limit: 6 } })
  @Header('Cache-Control', 'no-store')
  async zip(
    @IdParam('spaceId') spaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<StreamableFile> {
    const parts = await this.backstage.zip(viewer.userId, spaceId);
    return new StreamableFile(Readable.from(parts, { objectMode: false }), {
      type: 'application/zip',
      disposition: 'attachment; filename="hau-truong.zip"',
    });
  }

  /** The body is read here and not before: only for somebody who is signed in and not over a limit. Kept in memory. */
  @Put(':pictureId')
  // Twice what a day allows: thirty chosen at once, and some of them again.
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @UseInterceptors(
    EndsWhenSilent,
    FileFieldsInterceptor(
      [
        { name: 'picture', maxCount: 1 },
        { name: 'small', maxCount: 1 },
      ],
      {
        limits: {
          fileSize: BACKSTAGE.pictureBytes,
          files: 2,
          fields: 3,
          fieldSize: 1_000,
          parts: 5,
          headerPairs: 20,
        },
      },
    ),
  )
  add(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pictureId') id: string,
    @Ctx() ctx: RequestContext,
    @Body$(addBackstageSchema) body: AddBackstageParsed,
    @UploadedFiles() files: Sent | undefined,
  ): Promise<AddedBackstageDto> {
    return this.backstage.add(ctx, spaceId, id, body, {
      picture: files?.picture?.[0]?.buffer,
      small: files?.small?.[0]?.buffer,
    });
  }

  /**
   * The browser keeps the file and asks each time whether it still may show it: 304, or 404 once the person is out.
   * Has a limit of its own, `pictures` in common/rate-limits.ts: an album is hundreds of requests.
   */
  @Get(':pictureId/:size')
  async file(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pictureId') id: string,
    @Param('size') size: string,
    @CurrentViewer() viewer: Viewer,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    if (size !== 'picture' && size !== 'small') throw notFound();
    const fileId = await this.backstage.fileOf(viewer.userId, spaceId, id);
    // A picture never changes under its id.
    const tag = `"${id}"`;
    const hasIt = req.headers['if-none-match'] === tag;
    const bytes = hasIt ? null : await this.backstage.read(fileId, size);
    // Only now: a refusal must not stay in the browser.
    res.setHeader('ETag', tag);
    res.setHeader('Cache-Control', 'private, no-cache');
    if (!bytes) {
      res.status(304);
      return undefined;
    }
    return new StreamableFile(bytes, {
      type: 'image/jpeg',
      disposition: 'inline',
      length: bytes.length,
    });
  }

  @Post(':pictureId/keep')
  @HttpCode(204)
  keep(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pictureId') id: string,
    @Ctx() ctx: RequestContext,
    @Body$(keepBackstageSchema) body: KeepBackstageInput,
  ): Promise<void> {
    return this.backstage.keep(ctx, spaceId, id, body.isKept);
  }

  @Delete(':pictureId')
  @HttpCode(204)
  remove(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pictureId') id: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.backstage.remove(ctx, spaceId, id);
  }

  @Post(':pictureId/restore')
  @HttpCode(204)
  restore(
    @IdParam('spaceId') spaceId: string,
    @IdParam('pictureId') id: string,
    @Ctx() ctx: RequestContext,
  ): Promise<void> {
    return this.backstage.restore(ctx, spaceId, id);
  }
}
