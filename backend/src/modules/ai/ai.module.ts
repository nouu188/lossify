import { Module } from '@nestjs/common';
import { LineupModule } from '../lineup/lineup.module';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { AiActiveRuns } from './ai-active-runs';
import { AiChatsService } from './ai-chats.service';
import { aiClientProvider } from './ai-client';
import { AiLookupService } from './ai-lookup.service';
import { AiProposalsService } from './ai-proposals.service';
import { AiProposeToolsService } from './ai-propose-tools.service';
import { AiReadToolsService } from './ai-read-tools.service';
import { AiRunsService } from './ai-runs.service';
import { AiSettingsService } from './ai-settings.service';
import { AiToolsService } from './ai-tools.service';
import { AiController } from './ai.controller';

@Module({
  // The assistant reads and writes through the same services as the pages, so every rule applies to it too.
  imports: [LineupModule, SchedulingModule],
  controllers: [AiController],
  providers: [
    aiClientProvider,
    AiActiveRuns,
    AiSettingsService,
    AiRunsService,
    AiChatsService,
    AiProposalsService,
    AiToolsService,
    AiReadToolsService,
    AiProposeToolsService,
    AiLookupService,
  ],
  exports: [AiSettingsService],
})
export class AiModule {}
