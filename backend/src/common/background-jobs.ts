import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export const JOBS_AFTER_MS = Symbol('JOBS_AFTER_MS');
/** People who wake the server come first: it may have a tenth of a processor. */
export const jobsAfter = { provide: JOBS_AFTER_MS, useValue: 60_000 };

/**
 * What the server does by itself now and then, such as clean-ups. With a file here everything runs at the start and then as
 * often as it says. Online it waits until somebody has used the server for a minute: whoever only started, or was overtaken by
 * another process, must not take the database over. One job after the other then.
 */
@Injectable()
export class BackgroundJobs implements OnModuleDestroy {
  private readonly log = new Logger('Jobs');
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly waiting: (() => Promise<void>)[] = [];
  private last = Promise.resolve();
  private isOver = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(JOBS_AFTER_MS) afterMs: number,
  ) {
    let isPlanned = false;
    prisma.online?.onClaim(() => {
      if (isPlanned) return;
      isPlanned = true;
      this.timers.push(
        setTimeout(() => {
          // Somebody else has it by now: the next time that this server gets it.
          if (!prisma.online?.isMine) isPlanned = false;
          else for (const job of this.waiting.splice(0)) this.inTurn(job);
        }, afterMs).unref(),
      );
    });
  }

  /** `first`: what the first run does, if that is something else. */
  every(
    ms: number,
    name: string,
    work: () => Promise<unknown>,
    first = work,
  ): void {
    const safely = (job: () => Promise<unknown>) => async () => {
      try {
        await job();
      } catch (error) {
        this.log.error(
          `${name} failed`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    };
    const { online } = this.prisma;
    if (online) this.waiting.push(safely(first));
    else void safely(first)();
    this.timers.push(
      setInterval(() => {
        if (!online) return void safely(work)();
        if (online.isMine) this.inTurn(safely(work));
      }, ms).unref(),
    );
  }

  onModuleDestroy(): void {
    this.isOver = true;
    for (const timer of this.timers) clearTimeout(timer);
  }

  private inTurn(job: () => Promise<void>): void {
    this.last = this.last.then(() => (this.isOver ? undefined : job()));
  }
}
