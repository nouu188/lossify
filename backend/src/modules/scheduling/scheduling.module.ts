import { Module } from '@nestjs/common';
import {
  FreeTimeController,
  SpaceAvailabilityController,
} from './availability.controller';
import { BackstageHome } from '../backstage/backstage-home';
import { BackstageModule } from '../backstage/backstage.module';
import { AvailabilityService } from './availability.service';
import {
  CalendarFeedController,
  CalendarLinkController,
} from './calendar.controller';
import { CalendarService } from './calendar.service';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { RehearsalPollsController } from './rehearsal-polls.controller';
import { RehearsalPollsService } from './rehearsal-polls.service';
import { RehearsalsController } from './rehearsals.controller';
import { RehearsalsService } from './rehearsals.service';

@Module({
  imports: [BackstageModule],
  controllers: [
    RehearsalsController,
    RehearsalPollsController,
    FreeTimeController,
    SpaceAvailabilityController,
    HomeController,
    CalendarLinkController,
    CalendarFeedController,
  ],
  providers: [
    RehearsalsService,
    RehearsalPollsService,
    AvailabilityService,
    BackstageHome,
    HomeService,
    CalendarService,
  ],
  exports: [
    RehearsalsService,
    RehearsalPollsService,
    AvailabilityService,
    HomeService,
  ],
})
export class SchedulingModule {}
