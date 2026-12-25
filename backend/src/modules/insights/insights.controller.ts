import { Controller, Get } from '@nestjs/common';
import { CurrentViewer } from '../../common/request-context';
import type { Viewer } from '../../common/request-context';
import { IdParam, Query$ } from '../../common/zod.pipe';
import { statsQuerySchema } from '../../contracts/api';
import type {
  ClubOverviewDto,
  ClubStatsDto,
  StatsQuery,
} from '../../contracts/api';
import { OverviewService } from './overview.service';
import { StatsService } from './stats.service';

/** For club admins, and for people who run shows: AccessService.insights says what each of them gets. */
@Controller('workspaces/:workspaceId')
export class InsightsController {
  constructor(
    private readonly overviews: OverviewService,
    private readonly statistics: StatsService,
  ) {}

  @Get('overview')
  overview(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<ClubOverviewDto> {
    return this.overviews.overview(viewer.userId, workspaceId);
  }

  @Get('stats')
  stats(
    @IdParam('workspaceId') workspaceId: string,
    @CurrentViewer() viewer: Viewer,
    @Query$(statsQuerySchema) query: StatsQuery,
  ): Promise<ClubStatsDto> {
    return this.statistics.stats(viewer.userId, workspaceId, query.range);
  }
}
