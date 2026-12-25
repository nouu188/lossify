import { randomUUID } from 'node:crypto';
import { json } from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Env } from '../config/env';
import { because } from '../contracts/problems';
import { sendProblem, toProblem } from './problem';
import './request-context';
import { logSecurity, requestFacts } from './security-log';

/** Methods that change nothing. */
export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

/**
 * Allowed browser origins: APP_ORIGIN, CORS_ORIGINS, and (outside production) any localhost / 127.0.0.1 port.
 * A missing origin is never allowed here (originCheck accepts same-origin requests via Sec-Fetch-Site instead).
 */
export function isAllowedOrigin(env: Env, origin: string | undefined): boolean {
  if (!origin) return false;
  if (origin === env.APP_ORIGIN || env.CORS_ORIGINS.includes(origin))
    return true;
  return env.NODE_ENV !== 'production' && DEV_ORIGIN.test(origin);
}

/** Sets req.traceId and the X-Trace-Id response header. */
export function traceId(): RequestHandler {
  return (req, res, next) => {
    req.traceId = randomUUID();
    res.setHeader('X-Trace-Id', req.traceId);
    next();
  };
}

/** What a browser may keep. Routes can still set their own. */
export function cacheControl(value: string): RequestHandler {
  return (_req, res, next) => {
    res.setHeader('Cache-Control', value);
    next();
  };
}

/**
 * Rejects unsafe methods unless the request is same-origin or comes from an allowed origin. Behind ORIGIN_SECRET "same" is not
 * enough: the host in front has the page under more addresses, one for each version that it ever built.
 */
export function originCheck(env: Env): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.header('origin');
    const isSame = req.header('sec-fetch-site') === 'same-origin';
    if (
      isAllowedOrigin(env, origin) ||
      (isSame && !(origin && env.ORIGIN_SECRET))
    )
      return next();
    logSecurity('origin-refused', requestFacts(req));
    sendProblem(
      res,
      toProblem({
        status: 403,
        code: 'origin/forbidden',
        because: because('not-from-here'),
        instance: req.originalUrl.split('?')[0],
        traceId: req.traceId,
      }),
    );
  };
}

/** A phone in a full hall can pause for some seconds. One that says nothing for this long in the middle of a body has gone. */
export const SILENT_MS = 20_000;

/**
 * Reads JSON. Nobody listens when the sender falls silent, so Node closes the connection. That ends with the body: an answer may
 * take longer.
 */
export function jsonBody(silentMs = SILENT_MS): RequestHandler {
  const read = json({ limit: '100kb', inflate: false });
  return (req, res, next) => {
    if (!req.is('application/json')) return read(req, res, next);
    req.setTimeout(silentMs);
    read(req, res, (err) => {
      req.setTimeout(0);
      next(err);
    });
  };
}

/**
 * A body that is broken, cut off, too large or compressed is the sender's mistake: answered, not logged.
 * Looks at the status only, because errors of a broken gzip body have no `type`.
 */
export function bodyErrors(): ErrorRequestHandler {
  return (err: unknown, req, res, next) => {
    const status = (err as { status?: unknown } | null)?.status;
    if (
      res.headersSent ||
      typeof status !== 'number' ||
      status < 400 ||
      status > 499
    )
      return next(err);
    sendProblem(
      res,
      toProblem({
        status,
        code: 'validation/failed',
        because: because(status === 413 ? 'too-large' : 'unreadable'),
        instance: req.originalUrl.split('?')[0],
        traceId: req.traceId,
      }),
    );
  };
}
