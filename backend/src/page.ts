import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import express from 'express';
import type { RequestHandler } from 'express';
import { cacheControl } from './common/http-middleware';
import { joinCodeOf, withCard } from './common/page-card';
import type { JoinCard } from './common/page-card';
import type { Env } from './config/env';
import {
  HTTPS_ONLY,
  PAGE_HEADERS,
  inlineScripts,
  pagePolicy,
} from './contracts/page-policy';

/** For a mistyped link: there is no page here that could know the language of the reader. */
const MISSING = "Không có trang này.\nThis page doesn't exist.\n";

/**
 * Serves the built frontend, so that one process sends every answer and the headers of the page are tested here.
 * The page is read once: its policy names the scripts of this build. Restart after building the frontend again.
 */
export function servePage(
  app: NestExpressApplication,
  env: Env,
  webDir: string,
  /** null, or an error: the code opens nothing. */
  cardOf: (code: string) => Promise<JoinCard | null>,
): void {
  const dir = resolve(webDir);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const files = { index: false, redirect: false } as const;
  const general = withCard(html, { url: `${env.APP_ORIGIN}/`, card: null });
  /** Nothing behind this answers for an error, and a page without the name of a club still opens the app. */
  const pageFor = async (path: string): Promise<string> => {
    const code = joinCodeOf(path);
    if (!code) return general;
    const card = await cardOf(code).catch(() => null);
    return withCard(html, { url: `${env.APP_ORIGIN}/join/${code}`, card });
  };

  const page = express.Router();
  page.use(pageHeaders(html, env));
  // The names of these files change with their content.
  page.use(
    '/assets',
    packed(join(dir, 'assets')),
    express.static(join(dir, 'assets'), {
      ...files,
      immutable: true,
      maxAge: '1y',
    }),
  );
  page.use(cacheControl('no-cache'));
  page.use(express.static(dir, files));
  // A link in a public post is for the people who read it, not for a search engine.
  page.use('/join', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    next();
  });
  page.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    // A file that is missing must not look like a page: the service worker would keep it under that name.
    if (req.path.startsWith('/assets/') || req.path.includes('.'))
      res.status(404).type('text/plain').send(MISSING);
    else res.type('html').send(await pageFor(req.path));
  });

  const outsideApi: RequestHandler = (req, res, next) =>
    /^\/api(\/|$)/i.test(req.path) ? next() : page(req, res, next);
  app.use(outsideApi);
}

/**
 * The build leaves "name.js.br" beside its scripts and styles, a seventh smaller than what a proxy packs on the way. It
 * goes out under the name that was asked for. For a browser that cannot read it the proxy still packs the file itself.
 */
function packed(assets: string): RequestHandler {
  const names = new Set(readdirSync(assets));
  return (req, res, next) => {
    const { path } = req;
    if (!names.has(`${path.slice(1)}.br`)) return next();
    res.vary('Accept-Encoding');
    if (!req.acceptsEncodings('br')) return next();
    res.type(extname(path));
    res.setHeader('Content-Encoding', 'br');
    req.url = req.url.replace(path, `${path}.br`);
    next();
  };
}

/** In the place of the strict ones of the API. */
function pageHeaders(html: string, env: Env): RequestHandler {
  const https = env.APP_ORIGIN.startsWith('https:');
  const hashes = inlineScripts(html).map(
    (code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
  );
  const headers = {
    ...PAGE_HEADERS,
    'Content-Security-Policy': pagePolicy(hashes, { https }),
    ...(https && { 'Strict-Transport-Security': HTTPS_ONLY }),
  };
  return (_req, res, next) => {
    res.set(headers);
    next();
  };
}
