import { Module } from '@nestjs/common';
import {
  FreeTimeController,
  SpaceAvailabilityController,
} from './availability.controller';
import { AvailabilityService } from './availability.service';
import {
  CalendarFeedController,
  CalendarLinkController,
} from './calendar.controller';
import { CalendarService } from './calendar.service';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { RehearsalsController } from './rehearsals.controller';
import { RehearsalsService } from './rehearsals.service';

@Module({
  controllers: [
    RehearsalsController,
    FreeTimeController,
    SpaceAvailabilityController,
    HomeController,
    CalendarLinkController,
    CalendarFeedController,
  ],
  providers: [
    RehearsalsService,
    AvailabilityService,
    HomeService,
    CalendarService,
  ],
  exports: [RehearsalsService, AvailabilityService, HomeService],
})
export class SchedulingModule {}
