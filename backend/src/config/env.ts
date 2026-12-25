import { z } from 'zod';

const DAY = 86_400_000;
const LOCAL_ORIGIN = 'http://localhost:5173';

/** An address of this machine that nobody else can reach. */
const isLoopback = (host: string): boolean =>
  /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?)$/.test(host);
const isLocal = (origin: string): boolean =>
  isLoopback(new URL(origin).hostname);
const isSecure = (origin: string): boolean =>
  origin.startsWith('https:') || isLocal(origin);

/** Browsers send an origin without a path or a slash at the end, so that is what is kept. */
const origin = z
  .url({
    protocol: /^https?$/,
    abort: true,
    error: 'must be an address such as https://club.example',
  })
  .transform((v) => new URL(v).origin);
const commaList = z.string().transform((v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
const atLeastOne = z.coerce.number().int().positive();

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().default(3000),
    /** Only this machine by default: visitors come through the proxy. */
    HOST: z.string().min(1).default('127.0.0.1'),
    /** Whose X-Forwarded-For is believed, comma-separated. */
    TRUSTED_PROXY: commaList.prefault('loopback'),
    DATABASE_URL: z.string().default('file:./dev.db'),
    APP_ORIGIN: origin.optional(),
    /** Room for backstage pictures, all clubs together, in MB. They lie beside the database. 0: nobody can add any. */
    PICTURES_MAX_MB: z.coerce.number().int().nonnegative().default(5_000),
    /** Extra allowed browser origins, comma-separated. */
    CORS_ORIGINS: commaList.pipe(z.array(origin)).prefault(''),
    /** Folder of the built frontend. Set = this process serves the page as well (src/page.ts). */
    WEB_DIR: z
      .string()
      .optional()
      .transform((v) => (v ? v : undefined)),
    GOOGLE_CLIENT_ID: z
      .string()
      .optional()
      .transform((v) => (v ? v : null)),
    /** Folders from Google Drive in our own gallery. No key = Google's own view of a folder, everything else is the same. */
    GOOGLE_DRIVE_API_KEY: z
      .string()
      .optional()
      .transform((v) => (v ? v : null)),
    /** Whom to ask about personal data, as it stands on /privacy: an email or a name. */
    PRIVACY_CONTACT: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null)),
    DEV_LOGIN_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    DEV_LOGIN_CODE: z.string().optional(),
    SESSION_TTL_DAYS: atLeastOne.default(30),
    COOKIE_SECURE: z.enum(['true', 'false']).optional(),
    /** What one person, or one address without a session, may do in a minute (src/common/rate-limits.ts). */
    REQUESTS_PER_MINUTE: atLeastOne.default(900),
    /** The free-time board writes once for each cell: painting four weeks and clearing them again is 160. */
    WRITES_PER_MINUTE: atLeastOne.default(240),
    ANONYMOUS_WRITES_PER_MINUTE: atLeastOne.default(60),
    GOOGLE_SIGN_INS_PER_MINUTE: atLeastOne.default(100),
    /** May people start clubs in the app? "closed" = only the person who runs the server does (yarn club:create). */
    CLUB_SIGN_UP: z.enum(['open', 'closed']).default('open'),
    /** Clubs on this server, and new ones in 24 hours. From then on nobody can start one in the app. */
    CLUBS_MAX: atLeastOne.default(200),
    CLUBS_PER_DAY: atLeastOne.default(20),
    /** Lossify AI. No key = the assistant is off and everything else works. */
    ANTHROPIC_API_KEY: z
      .string()
      .optional()
      .transform((v) => (v ? v : null)),
    AI_MODEL: z.string().min(1).default('claude-opus-5-6'),
    /** Only for tests and the scripted demo server; unset = the real API. */
    AI_BASE_URL: z
      .string()
      .optional()
      .transform((v) => (v ? v : undefined)),
    /** Messages one person may send per day (club time zone). */
    AI_DAILY_MESSAGES: atLeastOne.default(40),
    /** Input + output tokens the whole server may use per calendar month. */
    AI_MONTHLY_TOKENS: atLeastOne.default(10_000_000),
  })
  .superRefine((e, ctx) => {
    const refuse = (key: keyof typeof e, message: string) =>
      ctx.addIssue({ code: 'custom', path: [key], message });
    const local = isLocal(e.APP_ORIGIN ?? LOCAL_ORIGIN);

    if (e.DEV_LOGIN_ENABLED) {
      // Everyone who can reach the server could sign in as anybody, with a code that is printed in the README.
      if (e.NODE_ENV === 'production')
        refuse('DEV_LOGIN_ENABLED', 'must be false in production');
      else if (!isLoopback(e.HOST) || !local)
        refuse(
          'DEV_LOGIN_ENABLED',
          'works only while HOST and APP_ORIGIN are localhost or 127.0.0.1',
        );
      if ((e.DEV_LOGIN_CODE?.length ?? 0) < 6)
        refuse(
          'DEV_LOGIN_CODE',
          'needs 6 characters or more when DEV_LOGIN_ENABLED=true',
        );
    }

    if (e.NODE_ENV !== 'production') return;
    // Plain http is fine on this machine, so that a production build can be tried before it goes online.
    if (!e.APP_ORIGIN)
      refuse('APP_ORIGIN', 'is needed in production: https://<your-domain>');
    else if (!isSecure(e.APP_ORIGIN))
      refuse('APP_ORIGIN', 'must start with https:// in production');
    if (!e.CORS_ORIGINS.every(isSecure))
      refuse('CORS_ORIGINS', 'must start with https:// in production');
    if (e.COOKIE_SECURE === 'false' && !local)
      refuse('COOKIE_SECURE', 'must not be false in production');
  })
  .transform((e) => ({
    ...e,
    APP_ORIGIN: e.APP_ORIGIN ?? LOCAL_ORIGIN,
    COOKIE_SECURE: e.COOKIE_SECURE
      ? e.COOKIE_SECURE === 'true'
      : e.NODE_ENV === 'production',
  }));

export type Env = z.infer<typeof envSchema>;

/** Off unless it was switched on, and never in production. envSchema also keeps it to this machine. */
export function isDevLoginAllowed(
  env: Pick<Env, 'NODE_ENV' | 'DEV_LOGIN_ENABLED'>,
): boolean {
  return env.DEV_LOGIN_ENABLED && env.NODE_ENV !== 'production';
}

export const ENV = Symbol('ENV');

export const SESSION_SLIDE_MS = 15 * DAY;

export function loadEnv(): Env {
  if (process.env.NODE_ENV !== 'test') {
    try {
      process.loadEnvFile('.env');
    } catch {
      /* no .env file: rely on the real environment */
    }
  }
  const r = envSchema.safeParse(process.env);
  if (!r.success) {
    throw new Error(
      'Invalid environment:\n' +
        r.error.issues
          .map((i) => `- ${i.path.join('.')} ${i.message}`)
          .join('\n'),
    );
  }
  return r.data;
}
