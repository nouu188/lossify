import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { compress } from './common/compress';
import {
  bodyErrors,
  cacheControl,
  isAllowedOrigin,
  jsonBody,
  originCheck,
  traceId,
} from './common/http-middleware';
import { readsInTurn } from './common/reads-in-turn';
import { wayIn } from './common/way-in';
import { isOnline } from './config/env';
import type { Env } from './config/env';
import { countSaves } from './database/online/saved-so-far';
import { LAST_EVENT_HEADER } from './contracts/constants';
import { RealtimeHub } from './modules/realtime/realtime.hub';
import { WorkspacesService } from './modules/workspaces/workspaces.service';
import { servePage } from './page';

/**
 * Express-level setup shared by main.ts and the e2e helpers.
 * Create the app with `{ bodyParser: false }` so that bodyErrors() answers for bodies nobody can read.
 * CORS is for the frontends on other local ports; in production the page has the same origin as the API.
 */
export function configureApp(app: NestExpressApplication, env: Env): void {
  app.setGlobalPrefix('api');
  app.disable('x-powered-by');
  app.set('trust proxy', env.ORIGIN_SECRET ? false : env.TRUSTED_PROXY);
  if (env.ORIGIN_SECRET)
    app.use(wayIn(env.ORIGIN_SECRET, isOnline(env.DATABASE_URL)));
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
  const hub = app.get(RealtimeHub);
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(LAST_EVENT_HEADER, hub.lastId);
    next();
  });
  app.use('/api', readsInTurn());
  if (env.COMPRESS) app.use('/api', compress());
  if (env.WEB_DIR) {
    const workspaces = app.get(WorkspacesService);
    servePage(app, env, env.WEB_DIR, (code) => workspaces.cardOf(code));
  }
  app.use(cookieParser());
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(env, origin)),
    credentials: true,
    exposedHeaders: ['X-Trace-Id', 'Retry-After', LAST_EVENT_HEADER],
  });
  app.use(originCheck(env));
  app.use(jsonBody());
  app.use(bodyErrors());
  if (isOnline(env.DATABASE_URL)) app.use(countSaves);
  app.enableShutdownHooks();
}
