import { Logger } from '@nestjs/common';
import type { Request } from 'express';
import { logSecurity, requestFacts, withoutSecrets } from './security-log';

describe('security log', () => {
  const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

  beforeEach(() => jest.useFakeTimers({ now: 0 }));
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });
  afterAll(() => jest.restoreAllMocks());

  it('writes the event and ids, and nothing else about the person or the request', () => {
    const req = {
      viewer: { userId: 'u1', email: 'a@x.dev', name: 'A', sessionId: 'hash' },
      ip: '203.0.113.7',
      originalUrl: '/api/me?code=123',
      headers: { cookie: 'lossify_sid=secret' },
      traceId: 't1',
    } as unknown as Request;
    logSecurity('access-refused', requestFacts(req));
    expect(log).toHaveBeenCalledWith({
      event: 'access-refused',
      userId: 'u1',
      ip: '203.0.113.7',
      path: '/api/me',
      traceId: 't1',
    });
  });

  it('leaves out the secrets that are part of an address', () => {
    expect(withoutSecrets('/api/calendar/abc123.ics?x=1')).toBe(
      '/api/calendar/[secret]',
    );
    expect(withoutSecrets('/API/Join/abc123/')).toBe('/API/Join/[secret]/');
    expect(withoutSecrets('/api/workspaces/w1/calendar-link')).toBe(
      '/api/workspaces/w1/calendar-link',
    );
  });

  it('stops a flood of one event, and still writes the others', () => {
    for (let i = 0; i < 1_000; i++) logSecurity('rate-limited', {});
    expect(log).toHaveBeenCalledTimes(60);
    expect(warn).toHaveBeenCalledTimes(1);
    logSecurity('role-changed', { targetId: 'm1' });
    expect(log).toHaveBeenLastCalledWith({
      event: 'role-changed',
      targetId: 'm1',
    });

    jest.advanceTimersByTime(60_000);
    logSecurity('rate-limited', {});
    expect(log).toHaveBeenCalledTimes(62);
  });
});
