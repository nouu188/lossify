import { Test } from '@nestjs/testing';
import type { TestingModuleBuilder } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { AppError } from '../../src/common/app-error';
import { ENV } from '../../src/config/env';
import { because } from '../../src/contracts/problems';
import { PrismaService } from '../../src/database/prisma.service';
import { GoogleVerifier } from '../../src/modules/identity/google-verifier';
import { RealtimeHub } from '../../src/modules/realtime/realtime.hub';

interface FakeProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: null;
}

/** Accepts `good:<email>` tokens; anything else is rejected like a bad Google credential. */
const fakeGoogle = {
  verify(credential: string): Promise<FakeProfile> {
    const match = /^good:(.+)$/.exec(credential);
    if (!match) {
      return Promise.reject(
        new AppError(401, 'auth/invalid-credential', because('sign-in/google')),
      );
    }
    const email = match[1].toLowerCase();
    return Promise.resolve({
      sub: `g-${email}`,
      email,
      emailVerified: true,
      name: email.split('@')[0],
      picture: null,
    });
  },
};

/** `customize` replaces more providers, e.g. everything that would reach the internet, or ENV. */
export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<{
  app: NestExpressApplication;
  prisma: PrismaService;
  hub: RealtimeHub;
}> {
  const moduleRef = await customize(
    Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GoogleVerifier)
      .useValue(fakeGoogle),
  ).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  configureApp(app, app.get(ENV));
  await app.init();
  return { app, prisma: app.get(PrismaService), hub: app.get(RealtimeHub) };
}
