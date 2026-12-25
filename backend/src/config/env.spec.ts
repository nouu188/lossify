import { envSchema, isDevLoginAllowed } from './env';

const production = {
  NODE_ENV: 'production',
  APP_ORIGIN: 'https://club.example',
  DATABASE_URL: 'file:/var/lib/lossify/lossify.db',
};
/** As in render.yaml. */
const online = {
  ...production,
  HOST: '0.0.0.0',
  DATABASE_URL: 'libsql://club.example.turso.io',
  DATABASE_TOKEN: 'a-token',
  ORIGIN_SECRET: 'x'.repeat(64),
};
const devLogin = { DEV_LOGIN_ENABLED: 'true', DEV_LOGIN_CODE: 'lossify-dev' };

/** The settings that are refused, by name. */
const refused = (settings: Record<string, string | undefined>): unknown[] =>
  envSchema.safeParse(settings).error?.issues.map((i) => i.path[0]) ?? [];

describe('envSchema', () => {
  it('listens on this machine only and trusts only a proxy on it, unless told otherwise', () => {
    const env = envSchema.parse({});
    expect(env.NODE_ENV).toBe('development');
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.TRUSTED_PROXY).toEqual(['loopback']);
    expect(
      envSchema.parse({ TRUSTED_PROXY: 'loopback, 10.0.0.2' }).TRUSTED_PROXY,
    ).toEqual(['loopback', '10.0.0.2']);
    expect(envSchema.parse({ TRUSTED_PROXY: '' }).TRUSTED_PROXY).toEqual([]);
  });

  it('keeps origins the way a browser sends them', () => {
    const env = envSchema.parse({
      APP_ORIGIN: 'https://Club.example/',
      CORS_ORIGINS: 'https://preview.example/app, http://localhost:5174',
    });
    expect(env.APP_ORIGIN).toBe('https://club.example');
    expect(env.CORS_ORIGINS).toEqual([
      'https://preview.example',
      'http://localhost:5174',
    ]);
    expect(refused({ APP_ORIGIN: 'club.example' })).toEqual(['APP_ORIGIN']);
    expect(refused({ CORS_ORIGINS: 'javascript:alert(1)' })).toEqual([
      'CORS_ORIGINS',
    ]);
  });
});

it('lists folders of Google Drive only when there is a key', () => {
  const keyIn = (settings: Record<string, string>) =>
    envSchema.parse(settings).GOOGLE_DRIVE_API_KEY;
  expect(keyIn({})).toBeNull();
  // As it stands in .env.example.
  expect(keyIn({ GOOGLE_DRIVE_API_KEY: '' })).toBeNull();
  expect(keyIn({ GOOGLE_DRIVE_API_KEY: 'a-key' })).toBe('a-key');
});

it('has room for backstage pictures unless told otherwise, and 0 turns them off', () => {
  const room = (PICTURES_MAX_MB?: string) =>
    envSchema.parse({ PICTURES_MAX_MB }).PICTURES_MAX_MB;
  expect(room()).toBe(5_000);
  expect(room('0')).toBe(0);
  expect(refused({ PICTURES_MAX_MB: '-1' })).toEqual(['PICTURES_MAX_MB']);
  expect(refused({ PICTURES_MAX_MB: 'much' })).toEqual(['PICTURES_MAX_MB']);
});

it('names whom to ask about personal data only when somebody was named', () => {
  const contact = (PRIVACY_CONTACT?: string) =>
    envSchema.parse({ PRIVACY_CONTACT }).PRIVACY_CONTACT;
  expect(contact(' privacy@club.example ')).toBe('privacy@club.example');
  for (const nobody of [undefined, '', '  '])
    expect(contact(nobody)).toBeNull();
});

describe('what everybody can read', () => {
  // Only in the shape of real ones.
  const SECRETS = [
    'GOCSPX-abcdefghijklmnop',
    'eyJhbGciOiJFZERTQSJ9.eyJhIjoicncifQ.abc',
    'AIzaSyAbcdefghijklmnop',
    '0123456789abcdef'.repeat(4),
  ];

  it('is a client ID of Google, and nothing pasted into the wrong field', () => {
    const id = '1234-ab_c.apps.googleusercontent.com';
    const env = envSchema.parse({ GOOGLE_CLIENT_ID: ` ${id}\n` });
    expect(env.GOOGLE_CLIENT_ID).toBe(id);
    for (const empty of [undefined, '', ' '])
      expect(refused({ GOOGLE_CLIENT_ID: empty })).toEqual([]);
    for (const wrong of [...SECRETS, 'club', `https://${id}`, `${id}/`]) {
      expect(refused({ GOOGLE_CLIENT_ID: wrong })).toEqual([
        'GOOGLE_CLIENT_ID',
      ]);
      const said = envSchema.safeParse({ GOOGLE_CLIENT_ID: wrong }).error;
      expect(said?.message).not.toContain(wrong);
    }
  });

  it('is a person to ask, and not a key', () => {
    for (const person of ['Nguyễn Minh Khoa', 'club-sk-2026@club.example'])
      expect(refused({ PRIVACY_CONTACT: person })).toEqual([]);
    for (const PRIVACY_CONTACT of SECRETS) {
      expect(refused({ PRIVACY_CONTACT })).toEqual(['PRIVACY_CONTACT']);
      const said = envSchema.safeParse({ PRIVACY_CONTACT }).error;
      expect(said?.message).not.toContain(PRIVACY_CONTACT);
    }
  });
});

describe('a database online', () => {
  it('has an address without a secret in it, and a way there that nobody can read', () => {
    for (const DATABASE_URL of [
      'file:./dev.db',
      'libsql://club.example.turso.io',
      'https://club.example.turso.io',
      'http://127.0.0.1:5599',
    ])
      expect(refused({ DATABASE_URL })).toEqual([]);
    for (const DATABASE_URL of [
      'http://club.example.turso.io',
      'libsql://club.example.turso.io?authToken=a-token',
      'https://user:a-token@club.example.turso.io',
      'postgres://club.example/db',
      './dev.db',
      '',
    ]) {
      expect(refused({ DATABASE_URL })).toEqual(['DATABASE_URL']);
      const said = envSchema.safeParse({ DATABASE_URL }).error?.message;
      expect(said).not.toContain('a-token');
    }
    expect(refused({ DATABASE_TOKEN: 'two\nlines' })).toEqual([
      'DATABASE_TOKEN',
    ]);
    const env = envSchema.parse({ DATABASE_TOKEN: ' a-token\n' });
    expect(env.DATABASE_TOKEN).toBe('a-token');
    expect(envSchema.parse({ DATABASE_TOKEN: '' }).DATABASE_TOKEN).toBeNull();
    const pasted = { DATABASE_URL: ' libsql://club.example.turso.io\n' };
    expect(envSchema.parse(pasted).DATABASE_URL).toBe(
      'libsql://club.example.turso.io',
    );
  });

  it('starts with everything that is needed, and names all that is missing at once', () => {
    expect(refused(online)).toEqual([]);
    for (const nothing of [undefined, '', ' '])
      expect(
        refused({
          ...online,
          APP_ORIGIN: nothing,
          DATABASE_URL: nothing,
          GOOGLE_CLIENT_ID: 'a-secret',
        }),
      ).toEqual(['GOOGLE_CLIENT_ID', 'DATABASE_URL', 'APP_ORIGIN']);
    for (const key of ['DATABASE_TOKEN', 'ORIGIN_SECRET'])
      expect(refused({ ...online, [key]: '' })).toEqual([key]);
  });

  it('may do without a secret where nobody gets past the one in front, or there is none', () => {
    const open = { ...online, ORIGIN_SECRET: '' };
    expect(refused({ ...open, HOST: '127.0.0.1' })).toEqual([]);
    expect(refused({ ...open, WEB_DIR: '../frontend/dist' })).toEqual([]);
    // A server of your own, as before: a firewall lets only the proxy in.
    expect(refused({ ...production, HOST: '0.0.0.0' })).toEqual([]);
  });

  it('changes nothing for a server of your own unless told so', () => {
    expect(envSchema.parse({})).toMatchObject({
      DATABASE_URL: 'file:./dev.db',
      ORIGIN_SECRET: null,
      STREAM_SECONDS: 1_800,
      COMPRESS: false,
      SENT_MAX_MB: 0,
      FIRST_CLUB_NAME: null,
      FIRST_ADMIN_EMAIL: null,
    });
  });

  it('is behind a secret that nobody guesses', () => {
    expect(refused({ ORIGIN_SECRET: 'x'.repeat(31) })).toEqual([
      'ORIGIN_SECRET',
    ]);
    expect(refused({ ORIGIN_SECRET: `${'x'.repeat(31)} x` })).toEqual([
      'ORIGIN_SECRET',
    ]);
    expect(refused({ ORIGIN_SECRET: 'x'.repeat(32) })).toEqual([]);
  });

  it('takes no key that costs money behind that secret, unless somebody says that it may', () => {
    const ANTHROPIC_API_KEY = 'a-key';
    const behind = { ORIGIN_SECRET: 'x'.repeat(32) };
    expect(refused({ ANTHROPIC_API_KEY })).toEqual([]);
    expect(refused({ ...behind, ANTHROPIC_API_KEY })).toEqual([
      'ANTHROPIC_API_KEY',
    ]);
    const mayCost = { ...behind, ANTHROPIC_API_KEY, AI_MAY_COST_MONEY: 'true' };
    expect(refused(mayCost)).toEqual([]);
  });

  it('begins with a club and its admin, not with half of that', () => {
    const FIRST_CLUB_NAME = 'CLB Âm nhạc';
    const FIRST_ADMIN_EMAIL = 'boss@club.example';
    expect(refused({ FIRST_CLUB_NAME, FIRST_ADMIN_EMAIL })).toEqual([]);
    expect(refused({ FIRST_CLUB_NAME })).toEqual(['FIRST_ADMIN_EMAIL']);
    expect(refused({ FIRST_ADMIN_EMAIL })).toEqual(['FIRST_CLUB_NAME']);
  });
});

describe('developer sign-in', () => {
  it.each([{}, { NODE_ENV: 'development' }, { NODE_ENV: 'test' }])(
    'works on this machine with %j',
    (mode) => {
      for (const APP_ORIGIN of [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://[::1]:5173',
      ]) {
        const env = envSchema.parse({ ...devLogin, ...mode, APP_ORIGIN });
        expect(isDevLoginAllowed(env)).toBe(true);
      }
    },
  );

  it.each([{}, { NODE_ENV: 'development' }, { NODE_ENV: 'test' }])(
    'is refused where others can reach it, with %j',
    (mode) => {
      const reachable = [
        { APP_ORIGIN: 'https://club.example' },
        { APP_ORIGIN: 'http://localhost.club.example' },
        { HOST: '0.0.0.0' },
        { HOST: '::' },
        { HOST: '192.168.1.20' },
      ];
      for (const settings of reachable)
        expect(refused({ ...devLogin, ...mode, ...settings })).toEqual([
          'DEV_LOGIN_ENABLED',
        ]);
    },
  );

  it('is refused with a database online, but not with a stand-in here', () => {
    for (const DATABASE_URL of ['libsql://a.turso.io', 'https://a.turso.io'])
      expect(refused({ ...devLogin, DATABASE_URL })).toEqual([
        'DEV_LOGIN_ENABLED',
      ]);
    const here = { DATABASE_URL: 'http://127.0.0.1:5599' };
    expect(refused({ ...devLogin, ...here })).toEqual([]);
    expect(refused({ ...devLogin, DATABASE_URL: 'nothing' })).toEqual([
      'DATABASE_URL',
    ]);
  });

  it('is refused in production, also on this machine', () => {
    expect(
      refused({ ...production, ...devLogin, APP_ORIGIN: 'http://localhost' }),
    ).toEqual(['DEV_LOGIN_ENABLED']);
    expect(
      isDevLoginAllowed({ NODE_ENV: 'production', DEV_LOGIN_ENABLED: true }),
    ).toBe(false);
  });

  it('needs a code, and is off unless switched on', () => {
    expect(refused({ ...devLogin, DEV_LOGIN_CODE: 'short' })).toEqual([
      'DEV_LOGIN_CODE',
    ]);
    expect(isDevLoginAllowed(envSchema.parse({}))).toBe(false);
  });
});

describe('starting clubs', () => {
  it('is open with room for 200 clubs, 20 a day, unless told otherwise', () => {
    expect(envSchema.parse({})).toMatchObject({
      CLUB_SIGN_UP: 'open',
      CLUBS_MAX: 200,
      CLUBS_PER_DAY: 20,
    });
    expect(
      envSchema.parse({ CLUB_SIGN_UP: 'closed', CLUBS_MAX: '5' }),
    ).toMatchObject({ CLUB_SIGN_UP: 'closed', CLUBS_MAX: 5 });
  });

  it('refuses a word it does not know, instead of staying open', () => {
    expect(refused({ CLUB_SIGN_UP: 'off', CLUBS_MAX: '0' })).toEqual([
      'CLUB_SIGN_UP',
      'CLUBS_MAX',
    ]);
  });
});

describe('production', () => {
  it('accepts a complete configuration, with a Secure cookie', () => {
    const env = envSchema.parse(production);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.DEV_LOGIN_ENABLED).toBe(false);
  });

  it('refuses a missing address, plain http and a cookie that is not Secure', () => {
    expect(refused({ NODE_ENV: 'production' })).toEqual([
      'DATABASE_URL',
      'APP_ORIGIN',
    ]);
    expect(
      refused({ ...production, APP_ORIGIN: 'http://club.example' }),
    ).toEqual(['APP_ORIGIN']);
    expect(
      refused({ ...production, CORS_ORIGINS: 'http://preview.example' }),
    ).toEqual(['CORS_ORIGINS']);
    expect(refused({ ...production, COOKIE_SECURE: 'false' })).toEqual([
      'COOKIE_SECURE',
    ]);
  });

  it('can be tried on this machine over plain http', () => {
    const env = envSchema.parse({
      ...production,
      APP_ORIGIN: 'http://localhost:3000',
      COOKIE_SECURE: 'false',
    });
    expect(env.COOKIE_SECURE).toBe(false);
  });
});
