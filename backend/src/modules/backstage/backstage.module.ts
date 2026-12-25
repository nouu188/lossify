import { Module } from '@nestjs/common';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { BackstageController } from './backstage.controller';
import { BackstageService } from './backstage.service';
import { PictureBudget } from './picture-budget';
import { PictureFiles } from './picture-files';
import { PictureStore } from './picture-store';
import { PictureTable } from './picture-table';

@Module({
  controllers: [BackstageController],
  providers: [
    BackstageService,
    PictureBudget,
    {
      provide: PictureStore,
      inject: [ENV, PrismaService],
      useFactory: (env: Env, { online }: PrismaService): PictureStore =>
        online ? new PictureTable(online) : new PictureFiles(env.DATABASE_URL),
    },
  ],
  exports: [PictureBudget],
})
export class BackstageModule {}
