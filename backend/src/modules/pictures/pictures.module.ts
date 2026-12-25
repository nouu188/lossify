import { Module } from '@nestjs/common';
import { MusicModule } from '../music/music.module';
import { DriveApi } from './drive-api';
import { DriveFoldersService } from './drive-folders.service';
import { PicturesController } from './pictures.controller';
import { PicturesService } from './pictures.service';

@Module({
  imports: [MusicModule],
  controllers: [PicturesController],
  providers: [PicturesService, DriveFoldersService, DriveApi],
})
export class PicturesModule {}
