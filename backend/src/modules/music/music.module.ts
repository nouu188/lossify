import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { LinksService } from './links.service';
import { MusicController } from './music.controller';
import { MusicService } from './music.service';
import { FETCH, OutboundClient } from './outbound.client';

@Module({
  controllers: [MusicController],
  providers: [
    MusicService,
    CatalogService,
    LinksService,
    OutboundClient,
    { provide: FETCH, useValue: fetch },
  ],
  // `pictures` asks Google Drive with it.
  exports: [OutboundClient],
})
export class MusicModule {}
