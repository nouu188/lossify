import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request, RequestHandler, Response } from 'express';
import { ORIGIN_SECRET_HEADER } from '../contracts/constants';
import { logSecurity, requestFacts } from './security-log';

const digest = (text: string) => createHash('sha256').update(text).digest();
const RUNS = JSON.stringify({ status: 'ok', db: 'ok' });

/**
 * For a server whose own address anybody could find out (deploy/ONLINE.md): only requests that came through the host in front
 * carry the secret. Everybody else gets nothing but /api/health, which the host of this server needs to see whether it runs.
 * Both answers are as short as they can be, and cost no work: that host counts every byte, also of a flood. The first of all
 * middlewares, and no limit stands before it: a server that says "too many requests" to its host is started again.
 *
 * `isHealthSaid`: there is nothing to look at for /api/health (SystemController). Otherwise it goes on to it.
 *
 * Behind it, what the host in front says about the visitor is true: he can't send these two headers himself.
 */
export function wayIn(secret: string, isHealthSaid: boolean): RequestHandler {
  const right = digest(secret);
  return (req, res, next) => {
    const sent = req.header(ORIGIN_SECRET_HEADER);
    delete req.headers[ORIGIN_SECRET_HEADER];
    // Of the digests, so that the time tells nothing, not even how long the secret is.
    if (sent !== undefined && timingSafeEqual(digest(sent), right)) {
      // Without an address all visitors who are not signed in share one limit.
      Object.defineProperty(req, 'ip', { value: visitorOf(req) ?? '' });
      return next();
    }
    if (req.method === 'GET' && req.path === '/api/health')
      return isHealthSaid ? say(res, 200, RUNS) : next();
    logSecurity('origin-refused', requestFacts(req));
    // Also for whoever sends a lot: the rest is not waited for.
    res.setHeader('Connection', 'close');
    say(res, 403);
  };
}

function say(res: Response, status: number, text = ''): void {
  res.sendDate = false;
  if (text) res.setHeader('Content-Type', 'application/json');
  res.writeHead(status, { 'Content-Length': text.length }).end(text);
}

/** The first of these that is one address, and nothing else. */
const visitorOf = (req: Request): string | undefined =>
  ['x-vercel-forwarded-for', 'x-real-ip']
    .map((name) => req.header(name)?.trim())
    .find((address) => address !== undefined && isIP(address) !== 0);
