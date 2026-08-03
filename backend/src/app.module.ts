import { Module } from '@nestjs/common';
import { ActivityModule } from './modules/activity/activity.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { IdentityModule } from './modules/identity/identity.module';
import { LineupModule } from './modules/lineup/lineup.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { SpacesModule } from './modules/spaces/spaces.module';
import { SystemModule } from './modules/system/system.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';

@Module({
  imports: [
    SystemModule,
    IdentityModule,
    WorkspacesModule,
    CatalogModule,
    SpacesModule,
    LineupModule,
    SchedulingModule,
    ActivityModule,
  ],
})
export class AppModule {}
