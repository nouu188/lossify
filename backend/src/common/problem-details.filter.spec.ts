import { ArgumentsHost, HttpException, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import {
  AppError,
  fieldError,
  inEnglish,
  notFound,
  staleVersion,
  validation,
} from './app-error';
import { ProblemDetailsFilter } from './problem-details.filter';
import { LogicError } from '../contracts/logic';
import { because } from '../contracts/problems';
import type { ProblemReason } from '../contracts/problems';
import { Prisma } from '../generated/prisma/client';

function run(exception: unknown, url = '/api/x?y=1') {
  const res = {
    headersSent: false,
    writableEnded: false,
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    type() {
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    hasHeader(k: string) {
      return k in this.headers;
    },
    end() {
      this.writableEnded = true;
    },
  };
  const req = { originalUrl: url, traceId: 'trace-1' };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return res;
}

describe('ProblemDetailsFilter', () => {
  const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  beforeAll(() =>
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
  );
  afterAll(() => jest.restoreAllMocks());

  it('gives the page a reason for whatever goes wrong, and English only for logs', () => {
    const known = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('x', {
        code,
        clientVersion: '7',
      });
    for (const [error, reason] of [
      [notFound(), 'not-found'],
      [
        new LogicError('song/not-finalized', because('song/not-in-lineup')),
        'song/not-in-lineup',
      ],
      [new ThrottlerException(), 'too-many-requests'],
      ...[
        [400, 'unreadable'],
        [401, 'sign-in'],
        [403, 'forbidden'],
        [404, 'not-found'],
        [413, 'backstage/not-a-picture'],
        [418, 'internal'],
      ].map(([status, why]) => [
        new HttpException('English', status as number),
        why,
      ]),
      [known('P2002'), 'already-exists'],
      [known('P2025'), 'not-found'],
      [known('P2003'), 'not-found'],
      [known('P1001'), 'internal'],
      [new Error('Request aborted'), 'unreadable'],
      [new Error('disk full at /var/lib'), 'internal'],
      ['a string', 'internal'],
    ] as const)
      expect(run(error).body).toMatchObject({
        reason,
        detail: inEnglish({ reason: reason as ProblemReason }),
      });
    expect(
      run(validation([fieldError('body.x', 'Too big: expected ...')])).body,
    ).toMatchObject({
      reason: 'check-fields',
      errors: [{ path: 'body.x', reason: 'field/wrong' }],
    });
  });

  it('renders AppError with its status, code and extras', () => {
    const res = run(staleVersion({ id: 'x' }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({
      status: 409,
      code: 'conflict/stale-version',
      type: 'https://lossify.app/problems/conflict-stale-version',
      instance: '/api/x',
      traceId: 'trace-1',
      current: { id: 'x' },
    });
  });

  it('uses about:blank for plain HTTP codes', () => {
    expect(run(notFound()).body).toMatchObject({
      type: 'about:blank',
      code: 'not-found',
    });
  });

  it('maps a LogicError to 409, or 404 for section/not-found', () => {
    expect(
      run(new LogicError('song/already-finalized', because('song/in-lineup')))
        .statusCode,
    ).toBe(409);
    expect(
      run(new LogicError('section/not-found', because('section/gone')))
        .statusCode,
    ).toBe(404);
  });

  it('maps throttling to 429 with Retry-After', () => {
    const res = run(new ThrottlerException());
    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('60');
    expect(res.body).toMatchObject({ code: 'rate-limited' });
  });

  it('maps a plain HttpException 401 to auth/required', () => {
    const res = run(new HttpException('nope', 401));
    expect(res.body).toMatchObject({ status: 401, code: 'auth/required' });
  });

  it('writes refusals to the security log, but no ordinary 401 or 404', () => {
    log.mockClear();
    run(new HttpException('nope', 401));
    run(notFound());
    expect(log).not.toHaveBeenCalled();

    run(
      new AppError(
        401,
        'auth/invalid-credential',
        because('sign-in/wrong-code'),
      ),
    );
    run(
      new AppError(403, 'forbidden', because('club/only-admins')),
      '/api/join/abc',
    );
    run(new ThrottlerException());
    expect(log.mock.calls).toMatchObject([
      [{ event: 'sign-in-refused' }],
      [{ event: 'access-refused', path: '/api/join/[secret]' }],
      [{ event: 'rate-limited', traceId: 'trace-1' }],
    ]);
  });

  it('hides unknown errors behind a generic internal problem', () => {
    const res = run(new Error('database password is hunter2'));
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(res.body).toMatchObject({
      code: 'internal',
      detail: 'Something went wrong. Try again in a moment.',
    });
  });

  it('keeps AppError extras empty when none are given', () => {
    const res = run(
      new AppError(403, 'forbidden', because('club/only-admins')),
    );
    expect(res.body).toMatchObject({
      status: 403,
      detail: 'Only club admins can do this.',
    });
    expect((res.body as { errors?: unknown }).errors).toBeUndefined();
  });
});
