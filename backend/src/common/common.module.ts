import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service';
import { BackgroundJobs, jobsAfter } from './background-jobs';
import { Connections } from './connections';
import { UndoMemory } from './undo-memory';
import { ENV, loadEnv } from '../config/env';

@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => loadEnv() },
    AccessService,
    BackgroundJobs,
    Connections,
    UndoMemory,
    jobsAfter,
  ],
  exports: [ENV, AccessService, BackgroundJobs, UndoMemory],
})
export class CommonModule {}
