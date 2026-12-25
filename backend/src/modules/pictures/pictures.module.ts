import { Module } from '@nestjs/common';
import { MusicModule } from '../music/music.module';
import { DriveApi } from './drive-api';
import { DriveFoldersService } from './drive-folders.service';
import { PictureSortController } from './picture-sort.controller';
import { PictureSortService } from './picture-sort.service';
import { PicturesController } from './pictures.controller';
import { PicturesService } from './pictures.service';
import { SortCleanupService } from './sort-cleanup.service';
import { SortLooks } from './sort-looks';
import { SortNames } from './sort-names';
import { SortNews } from './sort-news';

@Module({
  imports: [MusicModule],
  controllers: [PictureSortController, PicturesController],
  providers: [
    PicturesService,
    PictureSortService,
    SortLooks,
    SortNames,
    SortNews,
    SortCleanupService,
    DriveFoldersService,
    DriveApi,
  ],
})
export class PicturesModule {}
