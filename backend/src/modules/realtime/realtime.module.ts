import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeController } from './realtime.controller';
import { RealtimeHub } from './realtime.hub';

@Global()
@Module({
  controllers: [RealtimeController],
  providers: [RealtimeHub],
  exports: [RealtimeHub],
})
export class RealtimeModule {
  constructor(hub: RealtimeHub, prisma: PrismaService) {
    prisma.online?.watch({
      isInUse: () => hub.connectionCount > 0,
      onTaken: () => hub.disconnectAll(),
      onNews: () => hub.startOver(),
    });
  }
}
