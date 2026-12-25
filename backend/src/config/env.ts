import { z } from 'zod';

const DAY = 86_400_000;
const LOCAL_ORIGIN = 'http://localhost:5173';
const LOCAL_DATABASE = 'file:./dev.db';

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
const orNull = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null));
/** An empty field in the form of a host is one that nobody has filled in. */
const emptyIsMissing = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
/** Goes into a header as it is. */
const secret = orNull.refine((v) => v === null || /^[\x21-\x7e]+$/.test(v), {
  error: 'must have no space and no line break in it',
});
/** How keys and tokens begin, those of Turso, Google and Anthropic, and what `openssl rand -hex` makes. */
const A_SECRET = /(^|\s)(eyJ|GOCSPX-|AIza|sk-)|[\da-f]{32}/;
const onOff = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

/** The database is somewhere else, not a file here. */
export const isOnline = (databaseUrl: string): boolean =>
  !databaseUrl.startsWith('file:');

/** Never quotes the address: people paste one with a token in it. */
export function wrongAddress(url: string): string | null {
  if (!isOnline(url)) return null;
  if (
    !URL.canParse(url) ||
    !/^(libsql|turso|https?):$/.test(new URL(url).protocol)
  )
    return 'must begin with file:, libsql:// or https://';
  const { protocol, hostname, username, password, search } = new URL(url);
  if (username || password || search)
    return 'must be only the address. The token belongs in DATABASE_TOKEN';
  if (protocol === 'http:' && !isLoopback(hostname))
    return 'must begin with libsql:// or https:// for another machine';
  return null;
}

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
    /** file:… for a database on this machine, libsql://… or https://… for one online (src/database/online). */
    DATABASE_URL: z.string().trim().optional(),
    /** Only for one online. It opens everything in it, so it never stands in the address, a log or an error. */
    DATABASE_TOKEN: secret,
    /**
     * Only behind a host that passes /api on and adds this as ORIGIN_SECRET_HEADER. Then nobody gets in past that host, and
     * what it says about the address of a visitor is true (src/common/way-in.ts).
     */
    ORIGIN_SECRET: secret.refine((v) => v === null || v.length >= 32, {
      error: 'needs 32 characters or more',
    }),
    APP_ORIGIN: z.preprocess(emptyIsMissing, origin.optional()),
    /** Room for backstage pictures, all clubs together, in MB. They lie beside the database. 0: nobody can add any. */
    PICTURES_MAX_MB: z.coerce.number().int().nonnegative().default(5_000),
    /**
     * What the host lets this server send in a calendar month, in MB, before it stops everything. The backstage pictures stop
     * before that: the large ones at 70 %, all at 84 %. 0: the host does not count.
     */
    SENT_MAX_MB: z.coerce.number().int().nonnegative().default(0),
    /** Live updates start again after so many seconds. A host in front of this server can end every answer after some time. */
    STREAM_SECONDS: z.coerce.number().int().min(10).max(86_400).default(1_800),
    /** Makes answers smaller here. Off: the proxy in front does it. */
    COMPRESS: onOff,
    /**
     * For a server without a command line: the first club and the address of its admin, who then signs in with Google. Used only
     * until somebody is in a club.
     */
    FIRST_CLUB_NAME: orNull,
    FIRST_ADMIN_EMAIL: orNull,
    /** Extra allowed browser origins, comma-separated. */
    CORS_ORIGINS: commaList.pipe(z.array(origin)).prefault(''),
    /** Folder of the built frontend. Set = this process serves the page as well (src/page.ts). */
    WEB_DIR: z
      .string()
      .optional()
      .transform((v) => (v ? v : undefined)),
    /** Everybody gets it, before they sign in. So nothing else may stand here, above all not the "client secret" beside it. */
    GOOGLE_CLIENT_ID: orNull.refine(
      (v) => v === null || /^[\w-]+\.apps\.googleusercontent\.com$/.test(v),
      {
        error:
          'must be the client ID: it ends with .apps.googleusercontent.com',
      },
    ),
    /** Folders from Google Drive in our own gallery. No key = Google's own view of a folder, everything else is the same. */
    GOOGLE_DRIVE_API_KEY: orNull,
    /** Whom to ask about personal data, as it stands on /privacy: an email or a name. */
    PRIVACY_CONTACT: orNull.refine((v) => v === null || !A_SECRET.test(v), {
      error: 'looks like a key or a token, and everybody can read it',
    }),
    DEV_LOGIN_ENABLED: onOff,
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
    ANTHROPIC_API_KEY: orNull,
    /** With ORIGIN_SECRET the server is one that must not cost anything, so a key by itself is refused there. */
    AI_MAY_COST_MONEY: onOff,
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

    const database = e.DATABASE_URL ?? LOCAL_DATABASE;
    // An empty file has no tables, and the first question says no more than that.
    const isMissing = e.NODE_ENV === 'production' && !e.DATABASE_URL;
    const wrong = isMissing
      ? 'is needed in production: libsql://<database>.turso.io, or file:<path>'
      : wrongAddress(database);
    if (wrong) refuse('DATABASE_URL', wrong);
    const isFarAway = !wrong && isOnline(database) && !isLocal(database);
    if (!e.FIRST_CLUB_NAME !== !e.FIRST_ADMIN_EMAIL)
      refuse(
        e.FIRST_CLUB_NAME ? 'FIRST_ADMIN_EMAIL' : 'FIRST_CLUB_NAME',
        'is needed too: a club and its admin belong together',
      );

    if (e.DEV_LOGIN_ENABLED) {
      // Everyone who can reach the server could sign in as anybody, with a code that is printed in the README.
      if (e.NODE_ENV === 'production')
        refuse('DEV_LOGIN_ENABLED', 'must be false in production');
      else if (!isLoopback(e.HOST) || !local)
        refuse(
          'DEV_LOGIN_ENABLED',
          'works only while HOST and APP_ORIGIN are localhost or 127.0.0.1',
        );
      // An address that is still set in this terminal goes before the one in .env. This one would also take it from the server.
      else if (isFarAway)
        refuse(
          'DEV_LOGIN_ENABLED',
          'must be false with a database online. Is DATABASE_URL still set from something else? `unset DATABASE_URL`',
        );
      if ((e.DEV_LOGIN_CODE?.length ?? 0) < 6)
        refuse(
          'DEV_LOGIN_CODE',
          'needs 6 characters or more when DEV_LOGIN_ENABLED=true',
        );
    }

    if (e.ORIGIN_SECRET && e.ANTHROPIC_API_KEY && !e.AI_MAY_COST_MONEY)
      refuse(
        'ANTHROPIC_API_KEY',
        'costs money with each question, and this server is meant to cost none: remove it, or set AI_MAY_COST_MONEY=true',
      );

    if (e.NODE_ENV !== 'production') return;
    if (isFarAway && !e.DATABASE_TOKEN)
      refuse('DATABASE_TOKEN', 'is needed for a database online');
    // The page is somewhere else, and so is who comes in. Behind a proxy on this machine HOST is this machine.
    if (
      !isMissing &&
      isOnline(database) &&
      !e.ORIGIN_SECRET &&
      !e.WEB_DIR &&
      !isLoopback(e.HOST)
    )
      refuse(
        'ORIGIN_SECRET',
        'is needed: everybody can reach this server under its own address',
      );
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
    DATABASE_URL: e.DATABASE_URL ?? LOCAL_DATABASE,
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
