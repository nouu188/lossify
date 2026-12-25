import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadEnv } from './config/env';
import { PrismaService } from './database/prisma.service';

async function bootstrap() {
  // Files made from here on, the database above all, are for this account only.
  process.umask(0o077);
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger:
      env.NODE_ENV === 'production'
        ? new ConsoleLogger({ json: true })
        : undefined,
  });
  configureApp(app, env);
  // The host starts it again. It then reads the new tables, with which an older Lossify can go on.
  app.get(PrismaService).online?.onOutdated(() => {
    Logger.error('The newer Lossify did not start: this one starts anew');
    void app.close().finally(() => process.exit(1));
  });
  if (env.NODE_ENV === 'production') {
    if (!env.GOOGLE_CLIENT_ID)
      Logger.warn(
        'GOOGLE_CLIENT_ID is not set: nobody can sign in.',
        'Bootstrap',
      );
    if (!env.PRIVACY_CONTACT)
      Logger.warn(
        'PRIVACY_CONTACT is not set: /privacy sends people to an admin of their club.',
        'Bootstrap',
      );
  }
  await app.listen(env.PORT, env.HOST);
}

void bootstrap().catch((error: unknown) => {
  Logger.error(
    'Failed to start the application',
    error instanceof Error ? error.stack : String(error),
    'Bootstrap',
  );
  process.exitCode = 1;
});
