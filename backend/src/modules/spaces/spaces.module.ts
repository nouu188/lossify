import { Module } from '@nestjs/common';
import { SpaceMembersController } from './space-members.controller';
import { SpaceMembersService } from './space-members.service';
import { SpacesController } from './spaces.controller';
import { SpacesService } from './spaces.service';

@Module({
  controllers: [SpacesController, SpaceMembersController],
  providers: [SpacesService, SpaceMembersService],
})
export class SpacesModule {}
