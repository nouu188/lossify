import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { envSchema } from './config/env';

/** Without comments and empty lines. */
const lines = readFileSync(join(__dirname, '../../render.yaml'), 'utf8')
  .split('\n')
  .map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd())
  .filter((line) => line !== '');

/**
 * Everything that Render sets up. Read line by line and not as YAML on purpose: whatever is new here has to be looked at by
 * somebody who knows what it costs.
 */
describe('render.yaml', () => {
  const start = lines.indexOf('    envVars:') + 1;

  it('is one web service on the free plan, that nothing starts by itself', () => {
    expect(lines.slice(0, start)).toEqual([
      'previews:',
      '  generation: "off"',
      'services:',
      '  - type: web',
      '    name: lossify',
      '    runtime: node',
      '    plan: free',
      '    region: singapore',
      '    rootDir: backend',
      '    autoDeployTrigger: "off"',
      '    healthCheckPath: /api/health',
      '    buildCommand: yarn install --frozen-lockfile --production=false && yarn build && node dist/warm-up',
      '    startCommand: node --max-old-space-size=256 --max-semi-space-size=8 dist/main',
      '    envVars:',
    ]);
  });

  /** null: Render asks for it. */
  const settings = new Map<string, string | null>();
  const unknown: string[] = [];
  for (let i = start; i < lines.length; i += 2) {
    const [, key] = /^ {6}- key: ([A-Z_]+)$/.exec(lines[i]) ?? [];
    const [, value, sync] =
      /^ {8}(?:value: "?([^"]+)"?|(sync: false))$/.exec(lines[i + 1] ?? '') ??
      [];
    if (key && (value || sync)) settings.set(key, value ?? null);
    else unknown.push(lines[i]);
  }

  it('has nothing else behind the settings, and no secret in the file', () => {
    expect(unknown).toEqual([]);
    const asked = [...settings].filter(([, value]) => value === null);
    expect(asked.map(([key]) => key)).toEqual([
      'APP_ORIGIN',
      'DATABASE_URL',
      'DATABASE_TOKEN',
      'ORIGIN_SECRET',
      'GOOGLE_CLIENT_ID',
      'FIRST_CLUB_NAME',
      'FIRST_ADMIN_EMAIL',
      'PRIVACY_CONTACT',
      'GOOGLE_DRIVE_API_KEY',
    ]);
    // A key of Anthropic would cost money with every question.
    expect([...settings.keys()].join()).not.toMatch(/ANTHROPIC|^AI_|,AI_/);
  });

  it('gives the server settings that it knows and starts with', () => {
    const env = envSchema.parse({
      ...Object.fromEntries(settings),
      APP_ORIGIN: 'https://club.example',
      DATABASE_URL: 'libsql://club.example',
      DATABASE_TOKEN: 'a-token',
      ORIGIN_SECRET: 'x'.repeat(64),
      GOOGLE_CLIENT_ID: '1-a.apps.googleusercontent.com',
      FIRST_CLUB_NAME: 'CLB',
      FIRST_ADMIN_EMAIL: 'boss@club.example',
      PRIVACY_CONTACT: '',
      GOOGLE_DRIVE_API_KEY: '',
    });
    const NOT_OURS = ['NODE_VERSION', 'NODE_COMPILE_CACHE'];
    for (const key of settings.keys())
      if (!NOT_OURS.includes(key)) expect(env).toHaveProperty(key);
    expect(env).toMatchObject({
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      STREAM_SECONDS: 100,
      COMPRESS: true,
      PICTURES_MAX_MB: 1_000,
      SENT_MAX_MB: 5_000,
      CLUB_SIGN_UP: 'closed',
      ANTHROPIC_API_KEY: null,
      DEV_LOGIN_ENABLED: false,
    });
  });
});
