import type { Request, Response } from 'express';
import type { Env } from '../config/env';
import { envSchema } from '../config/env';
import { bodyErrors, isAllowedOrigin } from './http-middleware';

function env(overrides: Record<string, string> = {}): Env {
  const parsed = envSchema.parse({ NODE_ENV: 'development', ...overrides });
  return parsed;
}

describe('isAllowedOrigin', () => {
  it('accepts any localhost / 127.0.0.1 port outside production', () => {
    const e = env();
    expect(isAllowedOrigin(e, 'http://localhost:5174')).toBe(true);
    expect(isAllowedOrigin(e, 'http://localhost:5180')).toBe(true);
    expect(isAllowedOrigin(e, 'http://127.0.0.1:5176')).toBe(true);
  });

  it('rejects foreign origins and a missing origin', () => {
    const e = env();
    expect(isAllowedOrigin(e, 'http://evil.com')).toBe(false);
    expect(isAllowedOrigin(e, 'https://localhost.evil.com')).toBe(false);
    expect(isAllowedOrigin(e, undefined)).toBe(false);
  });

  it('production never allows localhost or 127.0.0.1 origins', () => {
    const prod = env({
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      APP_ORIGIN: 'https://lossify.example',
    });
    expect(isAllowedOrigin(prod, 'http://localhost:1234')).toBe(false);
    expect(isAllowedOrigin(prod, 'http://127.0.0.1:5173')).toBe(false);
    expect(isAllowedOrigin(prod, 'http://localhost')).toBe(false);
  });

  it('in production rejects dev ports unless listed in CORS_ORIGINS', () => {
    const prod = env({
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      APP_ORIGIN: 'https://lossify.example',
    });
    expect(isAllowedOrigin(prod, 'http://localhost:5174')).toBe(false);
    expect(isAllowedOrigin(prod, 'https://lossify.example')).toBe(true);
    const listed = env({
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      APP_ORIGIN: 'https://lossify.example',
      CORS_ORIGINS: 'http://localhost:5174, https://preview.example',
    });
    expect(isAllowedOrigin(listed, 'http://localhost:5174')).toBe(true);
    expect(isAllowedOrigin(listed, 'https://preview.example')).toBe(true);
    expect(isAllowedOrigin(listed, 'http://localhost:5175')).toBe(false);
  });
});

describe('bodyErrors', () => {
  const run = (error: unknown) => {
    const next = jest.fn();
    const answer = { status: 0, body: {} as unknown };
    const res = {
      status: (code: number) => ((answer.status = code), res),
      type: () => res,
      json: (body: unknown) => ((answer.body = body), res),
    };
    bodyErrors()(
      error,
      { originalUrl: '/api/x?y=1' } as Request,
      res as unknown as Response,
      next,
    );
    return { ...answer, next };
  };

  it('answers with the status of the error, also when it has no type', () => {
    for (const status of [400, 415]) {
      const { next, ...answer } = run({ status });
      expect(next).not.toHaveBeenCalled();
      expect(answer).toMatchObject({
        status,
        body: { status, code: 'validation/failed', instance: '/api/x' },
      });
    }
    expect(run({ status: 413 }).body).toMatchObject({
      detail: 'This is too long to send. Shorten it and try again.',
    });
  });

  it('passes everything else on', () => {
    for (const error of [new Error('bug'), { status: 500 }, 'text', null]) {
      const { next, status } = run(error);
      expect(next).toHaveBeenCalledWith(error);
      expect(status).toBe(0);
    }
  });
});
