import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { ENV } from '../config/env';
import type { Env } from '../config/env';
import { clientFor } from './client-for';
import { NoAnswer, Refused, messageOf } from './online/hrana';
import type { OnlineDatabase } from './online/online-database';
import { DatabaseUnavailable } from './online/unavailable';

export type Tx = Prisma.TransactionClient;
export type Db = PrismaService | Tx;

/** Before each new try at the start, in seconds. The last one again and again: a limit can last for days. */
const PAUSES = [1, 2, 5, 10, 20, 40, 60];

/** Not a wrong token or a migration that does not fit: those stay as they are, however often it is tried. */
const canPass = (error: unknown): boolean =>
  error instanceof Refused
    ? !error.isToken
    : error instanceof NoAnswer || error instanceof DatabaseUnavailable;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy, OnApplicationShutdown
{
  /** null: the database is a file here. */
  readonly online: OnlineDatabase | null;
  /** Only the tests have shorter ones. */
  secondMs = 1_000;

  constructor(@Inject(ENV) env: Env) {
    const { online, options } = clientFor(env);
    super(options);
    this.online = online;
  }

  async onModuleInit(): Promise<void> {
    // A server that wakes up has nobody who would start it again.
    for (let tries = 0; ; tries++)
      try {
        await this.online?.open();
        return await this.$connect();
      } catch (error) {
        if (!canPass(error)) throw error;
        const pause = PAUSES[Math.min(tries, PAUSES.length - 1)];
        Logger.error(
          `${messageOf((error as Error).cause ?? error)}. Trying again in ${pause} s.`,
          'Database',
        );
        await sleep(pause * this.secondMs);
      }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.online) await this.$disconnect();
  }

  /** Requests that still run have ended by now: nothing that is on its way is cut off. */
  async onApplicationShutdown(): Promise<void> {
    if (this.online) await this.$disconnect();
  }
}
