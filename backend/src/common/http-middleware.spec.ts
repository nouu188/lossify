import express from 'express';
import type { Request, Response } from 'express';
import { connect } from 'node:net';
import type { AddressInfo } from 'node:net';
import type { Env } from '../config/env';
import { envSchema } from '../config/env';
import { bodyErrors, isAllowedOrigin, jsonBody } from './http-middleware';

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
      DATABASE_URL: 'file:./club.db',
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
      DATABASE_URL: 'file:./club.db',
      COOKIE_SECURE: 'true',
      APP_ORIGIN: 'https://lossify.example',
    });
    expect(isAllowedOrigin(prod, 'http://localhost:5174')).toBe(false);
    expect(isAllowedOrigin(prod, 'https://lossify.example')).toBe(true);
    const listed = env({
      NODE_ENV: 'production',
      DATABASE_URL: 'file:./club.db',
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

describe('jsonBody', () => {
  const SILENT = 150;
  /** What comes back until the connection is closed, and how long that took. */
  async function send(text: string) {
    const app = express();
    app.use(jsonBody(SILENT));
    app.post('/', (req, res) => {
      const answer = () => res.json(req.body);
      // The AI, for one, thinks longer than any sender may be silent.
      setTimeout(answer, 3 * SILENT);
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((ready) => server.once('listening', ready));
    const { port } = server.address() as AddressInfo;
    const began = Date.now();
    const answer = await new Promise<string>((done) => {
      let all = '';
      const socket = connect(port, '127.0.0.1', () => socket.write(text));
      socket.on('data', (some) => (all += some.toString()));
      socket.on('close', () => done(all));
      socket.on('error', () => done(all));
    });
    await new Promise((closed) => server.close(closed));
    return { answer, ms: Date.now() - began };
  }
  const head = (length: number) =>
    'POST / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n' +
    `Content-Type: application/json\r\nContent-Length: ${length}\r\n\r\n`;

  it('gives up a sender who says nothing more in the middle of a body', async () => {
    const { answer, ms } = await send(`${head(50)}{"a`);
    expect(answer).not.toContain('200 OK');
    expect(ms).toBeGreaterThanOrEqual(SILENT - 10);
    expect(ms).toBeLessThan(20 * SILENT);
  });

  it('lets the answer to a whole body take its time', async () => {
    const { answer } = await send(`${head(7)}{"a":1}`);
    expect(answer).toContain('200 OK');
    expect(answer).toContain('{"a":1}');
  });
});
