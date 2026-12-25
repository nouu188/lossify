import { Module } from '@nestjs/common';
import { BackstageController } from './backstage.controller';
import { BackstageService } from './backstage.service';
import { PictureFiles } from './picture-files';

@Module({
  controllers: [BackstageController],
  providers: [BackstageService, PictureFiles],
})
export class BackstageModule {}
