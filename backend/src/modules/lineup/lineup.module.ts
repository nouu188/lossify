import { Module } from '@nestjs/common';
import { LineupController } from './lineup.controller';
import { LineupService } from './lineup.service';
import { SongPartsController } from './song-parts.controller';
import { SongPartsService } from './song-parts.service';
import { SongsController } from './songs.controller';
import { SongsService } from './songs.service';

@Module({
  controllers: [SongsController, SongPartsController, LineupController],
  providers: [SongsService, SongPartsService, LineupService],
  exports: [SongsService, LineupService],
})
export class LineupModule {}
