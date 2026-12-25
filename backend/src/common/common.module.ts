import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service';
import { UndoMemory } from './undo-memory';
import { ENV, loadEnv } from '../config/env';

@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => loadEnv() },
    AccessService,
    UndoMemory,
  ],
  exports: [ENV, AccessService, UndoMemory],
})
export class CommonModule {}
