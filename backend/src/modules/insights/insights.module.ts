import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { InsightsController } from './insights.controller';
import { OverviewService } from './overview.service';
import { StatsService } from './stats.service';

/** Overview and charts for admins. Reads only. */
@Module({
  imports: [AiModule],
  controllers: [InsightsController],
  providers: [OverviewService, StatsService],
})
export class InsightsModule {}
