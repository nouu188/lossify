import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import express from 'express';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { cacheControl } from './common/http-middleware';
import { joinCodeOf, withCard } from './common/page-card';
import type { JoinCard } from './common/page-card';
import type { Env } from './config/env';

const GOOGLE = 'https://accounts.google.com/gsi/';
/** Google's view of a shared folder, and no other page of Drive. */
const DRIVE_FOLDER = 'https://drive.google.com/embeddedfolderview';
/** The original of a picture, which only ever arrives as a download (`originalOf` in contracts/links.ts). */
const DRIVE_ORIGINALS = [
  'https://drive.google.com/uc',
  'https://drive.usercontent.google.com/download',
];
/** To hand on a picture as a file: the page takes it from what the browser has loaded already. */
const DRIVE_PICTURES = 'https://lh3.googleusercontent.com';
const YOUTUBE = 'https://www.youtube.com';
const PLAYERS = [
  YOUTUBE,
  'https://open.spotify.com',
  'https://w.soundcloud.com',
];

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

function pageHeaders(html: string, env: Env): RequestHandler[] {
  const https = env.APP_ORIGIN.startsWith('https:');
  return [
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          scriptSrc: [
            "'self'",
            ...inlineScriptHashes(html),
            `${GOOGLE}client`,
            `${YOUTUBE}/iframe_api`,
            `${YOUTUBE}/s/player/`,
          ],
          // Inline styles: the theme switch and the menus set them. A hash here would turn 'unsafe-inline' off.
          styleSrc: ["'self'", "'unsafe-inline'", `${GOOGLE}style`],
          // Google's profile pictures, and pictures in Google Drive.
          imgSrc: ["'self'", 'data:', 'https://*.googleusercontent.com'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", GOOGLE, DRIVE_PICTURES],
          frameSrc: [...PLAYERS, GOOGLE, DRIVE_FOLDER, ...DRIVE_ORIGINALS],
          manifestSrc: ["'self'"],
          workerSrc: ["'self'"],
          mediaSrc: ["'self'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: https ? [] : null,
        },
      },
      strictTransportSecurity: https,
      xFrameOptions: { action: 'deny' },
      // YouTube refuses to play without a referrer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      // Google's sign-in window reports back to the page that opened it.
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
    (_req, res, next) => {
      res.setHeader('Permissions-Policy', PERMISSIONS);
      next();
    },
  ];
}

/** The hashes of the scripts written in the page itself, for the script-src of its policy. */
function inlineScriptHashes(html: string): string[] {
  return [
    ...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi),
  ].map(
    ([, code]) =>
      `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
  );
}

const withPlayers = `(self ${PLAYERS.map((origin) => `"${origin}"`).join(' ')})`;
const PERMISSIONS = [
  ...['microphone', 'geolocation', 'payment', 'usb'].map(
    (feature) => `${feature}=()`,
  ),
  ...['autoplay', 'encrypted-media', 'fullscreen', 'picture-in-picture'].map(
    (feature) => `${feature}=${withPlayers}`,
  ),
  'screen-wake-lock=(self)',
  // Backstage pictures. The browser still asks the person.
  'camera=(self)',
].join(', ');
