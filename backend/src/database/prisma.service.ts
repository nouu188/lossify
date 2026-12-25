import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { ENV } from '../config/env';
import type { Env } from '../config/env';
import { SqliteAdapter } from './sqlite-adapter';

export type Tx = Prisma.TransactionClient;
export type Db = PrismaService | Tx;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(@Inject(ENV) env: Env) {
    super({ adapter: new SqliteAdapter(env.DATABASE_URL) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
