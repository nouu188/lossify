import { Controller, Get } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentViewer } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { IdParam, Query$ } from '../../common/zod.pipe';
import {
  songLookupQuerySchema,
  songSearchQuerySchema,
} from '../../contracts/api';
import type {
  SongLookupQuery,
  SongSearchDto,
  SongSearchQuery,
  TrackDto,
} from '../../contracts/api';
import { MusicService } from './music.service';

/** Each lookup can be a call to another site, which might block this server when there are too many. */
const LOOKUP_LIMIT = { default: { ttl: 60_000, limit: 30 } };

@Controller('workspaces/:workspaceId/songs')
export class MusicController {
  constructor(private readonly music: MusicService) {}

  @Get('search')
  search(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(songSearchQuerySchema) query: SongSearchQuery,
  ): Promise<SongSearchDto> {
    return this.music.search(viewer.userId, workspaceId, query);
  }

  @Get('lookup')
  @Throttle(LOOKUP_LIMIT)
  lookup(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(songLookupQuerySchema) query: SongLookupQuery,
  ): Promise<TrackDto> {
    return this.music.lookup(viewer.userId, workspaceId, query.url);
  }
}
