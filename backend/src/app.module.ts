import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module';
import { FairShareInterceptor } from './common/fair-share.interceptor';
import { ProblemDetailsFilter } from './common/problem-details.filter';
import { rateLimits } from './common/rate-limits';
import { SessionGuard } from './common/session.guard';
import { UserThrottlerGuard } from './common/user-throttler.guard';
import { ENV } from './config/env';
import { DatabaseModule } from './database/database.module';
import { AiModule } from './modules/ai/ai.module';
import { BackstageModule } from './modules/backstage/backstage.module';
import { GearModule } from './modules/gear/gear.module';
import { IdentityModule } from './modules/identity/identity.module';
import { InsightsModule } from './modules/insights/insights.module';
import { LineupModule } from './modules/lineup/lineup.module';
import { MusicModule } from './modules/music/music.module';
import { PicturesModule } from './modules/pictures/pictures.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { SpacesModule } from './modules/spaces/spaces.module';
import { SystemModule } from './modules/system/system.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({ inject: [ENV], useFactory: rateLimits }),
    CommonModule,
    DatabaseModule,
    RealtimeModule,
    SystemModule,
    IdentityModule,
    WorkspacesModule,
    SpacesModule,
    LineupModule,
    GearModule,
    SchedulingModule,
    MusicModule,
    PicturesModule,
    BackstageModule,
    AiModule,
    InsightsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: FairShareInterceptor },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule {}
