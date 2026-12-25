import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import helmet from 'helmet';
import {
  bodyErrors,
  cacheControl,
  isAllowedOrigin,
  originCheck,
  traceId,
} from './common/http-middleware';
import type { Env } from './config/env';
import { WorkspacesService } from './modules/workspaces/workspaces.service';
import { servePage } from './page';

/**
 * Express-level setup shared by main.ts and the e2e helpers.
 * Create the app with `{ bodyParser: false }` so that bodyErrors() answers for bodies nobody can read.
 * CORS is for the frontends on other local ports; in production the page has the same origin as the API.
 */
export function configureApp(app: NestExpressApplication, env: Env): void {
  app.setGlobalPrefix('api');
  app.set('trust proxy', env.TRUSTED_PROXY);
  app.use(traceId());
  // The strictest headers for everything; the page replaces them with its own.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      strictTransportSecurity: env.APP_ORIGIN.startsWith('https:'),
      xFrameOptions: { action: 'deny' },
    }),
  );
  app.use('/api', cacheControl('no-store'));
  if (env.WEB_DIR) {
    const workspaces = app.get(WorkspacesService);
    servePage(app, env, env.WEB_DIR, (code) => workspaces.cardOf(code));
  }
  app.use(cookieParser());
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(env, origin)),
    credentials: true,
    exposedHeaders: ['X-Trace-Id', 'Retry-After'],
  });
  app.use(originCheck(env));
  app.use(json({ limit: '100kb', inflate: false }));
  app.use(bodyErrors());
  app.enableShutdownHooks();
}
