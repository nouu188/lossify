import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentViewer, Public } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { IdParam } from '../../common/zod.pipe';
import type { CalendarLinkDto } from '../../contracts/api';
import { CalendarService } from './calendar.service';

/** Per IP. Calendar apps ask about once an hour, but a whole club can share one campus address. */
const FEED_LIMIT = { default: { ttl: 60_000, limit: 60 } };

/** The caller's own calendar address in a club. */
@Controller('workspaces/:workspaceId/calendar-link')
export class CalendarLinkController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  get(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<CalendarLinkDto> {
    return this.calendar.link(viewer.userId, workspaceId);
  }

  @Post()
  create(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<CalendarLinkDto> {
    return this.calendar.createLink(viewer.userId, workspaceId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<void> {
    return this.calendar.removeLink(viewer.userId, workspaceId);
  }
}

/** What calendar apps fetch. They cannot sign in, so the secret address is the key. */
@Controller('calendar')
export class CalendarFeedController {
  constructor(private readonly calendar: CalendarService) {}

  @Get(':token.ics')
  @Public()
  @Throttle(FEED_LIMIT)
  async feed(
    @Param('token') token: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const ics = await this.calendar.feed(token);
    // Set here, not with @Header, so that an error is never cached. Express adds the ETag and the 304.
    res.set({
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'private, max-age=300',
      'X-Robots-Tag': 'noindex',
    });
    return ics;
  }
}
