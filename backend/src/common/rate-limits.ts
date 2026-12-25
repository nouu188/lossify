import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';
import type { Request } from 'express';
import type { Env } from '../config/env';
import { SAFE_METHODS } from './http-middleware';

const MINUTE = 60_000;
const requestOf = (ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<Request>();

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
    { name: 'default', ttl: MINUTE, limit: 300 },
    { name: 'requests', limit: env.REQUESTS_PER_MINUTE, ...together },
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
