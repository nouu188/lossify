import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Env } from '../config/env';
import { SAFE_METHODS } from './http-middleware';

const MINUTE = 60_000;
/** An album is hundreds of small pictures. They must not use up what a person needs for everything else. */
const PICTURES_PER_MINUTE = 1_500;
const PICTURE = '/api/spaces/:spaceId/backstage/:pictureId/:size';
const requestOf = (ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<Request>();
const isPicture = (ctx: ExecutionContext) =>
  (requestOf(ctx).route as { path: string }).path === PICTURE;

/**
 * 300 a minute on each route, and two limits that count everything one person does. Without a session they
 * count per address, and a whole campus can share one: that is why sign-in has more room than other writes.
 */
export function rateLimits(env: Env): ThrottlerOptions[] {
  const together: Omit<ThrottlerOptions, 'limit'> = {
    ttl: MINUTE,
    // Over the limit, the next request is let in as soon as an old one is a minute ago.
    blockDuration: 0,
    generateKey: (_ctx, tracker, name) => `${name}:${tracker}`,
    setHeaders: false,
  };
  return [
    { name: 'default', ttl: MINUTE, limit: 300, skipIf: isPicture },
    {
      name: 'pictures',
      skipIf: (ctx) => !isPicture(ctx),
      limit: PICTURES_PER_MINUTE,
      ...together,
    },
    {
      name: 'requests',
      skipIf: isPicture,
      limit: env.REQUESTS_PER_MINUTE,
      ...together,
    },
    {
      name: 'writes',
      skipIf: (ctx) => SAFE_METHODS.has(requestOf(ctx).method),
      limit: (ctx) => {
        const req = requestOf(ctx);
        if (req.viewer) return env.WRITES_PER_MINUTE;
        return (req.route as { path: string }).path === '/api/auth/google'
          ? env.GOOGLE_SIGN_INS_PER_MINUTE
          : env.ANONYMOUS_WRITES_PER_MINUTE;
      },
      ...together,
    },
  ];
}
