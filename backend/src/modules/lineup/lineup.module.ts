import { Module } from '@nestjs/common';
import { LineupController } from './lineup.controller';
import { LineupService } from './lineup.service';
import { SongsController } from './songs.controller';
import { SongsService } from './songs.service';

@Module({
  controllers: [SongsController, LineupController],
  providers: [SongsService, LineupService],
  exports: [SongsService, LineupService],
})
export class LineupModule {}
