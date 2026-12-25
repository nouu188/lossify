import { Controller, Get, Query, Req, Sse, UseGuards } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Observable } from 'rxjs';
import { AccessService } from '../../common/access.service';
import { CurrentViewer } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { eventsQuerySchema } from '../../contracts/api';
import type { EventsQuery, LastEventDto } from '../../contracts/api';
import { EventsGuard } from './events.guard';
import type { EventsRequest } from './events.guard';
import { RealtimeHub } from './realtime.hub';
import type { StreamViewer } from './realtime.hub';

@Controller('events')
export class RealtimeController {
  constructor(
    private readonly hub: RealtimeHub,
    private readonly access: AccessService,
  ) {}

  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @UseGuards(EventsGuard)
  @Sse()
  stream(@Req() req: EventsRequest): Observable<MessageEvent> {
    return this.hub.stream(req.streamViewer as StreamViewer);
  }

  /** For a page whose stream does not get through: it asks now and then whether anything has happened. */
  @Get('last')
  async last(
    @CurrentViewer() viewer: Viewer,
    @Query(new ZodPipe(eventsQuerySchema, 'query')) q: EventsQuery,
  ): Promise<LastEventDto> {
    await this.access.workspace(viewer.userId, q.workspaceId);
    return { id: this.hub.lastId };
  }
}
