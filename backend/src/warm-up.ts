import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { flushCompileCache } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './config/env';

/**
 * The last step of a build: `node dist/warm-up` with NODE_COMPILE_CACHE. Starts the server once with an empty file and asks it a
 * few things, so that Node keeps what it has compiled. On a tenth of a processor that saves seconds of the real start. It uses
 * neither the real database nor any secret.
 */
async function warmUp(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'lossify-warm-up-'));
  Object.assign(process.env, {
    NODE_ENV: 'development',
    DATABASE_URL: `file:${join(dir, 'empty.db')}`,
    DATABASE_TOKEN: '',
    APP_ORIGIN: 'http://localhost:5173',
    ORIGIN_SECRET: '',
    FIRST_CLUB_NAME: '',
    FIRST_ADMIN_EMAIL: '',
    DEV_LOGIN_ENABLED: 'false',
  });
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'ignore' });
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
      bodyParser: false,
      logger: ['error', 'warn'],
    });
    configureApp(app, loadEnv());
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    for (const path of ['health', 'auth/config', 'me', 'nothing-here'])
      await (await fetch(`http://127.0.0.1:${port}/api/${path}`)).text();
    await app.close();
    flushCompileCache();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The server starts without this as well, only later.
warmUp().then(
  () => process.exit(),
  (error: unknown) => {
    Logger.warn(`Not warmed up: ${(error as Error).message}`, 'WarmUp');
    process.exit();
  },
);
