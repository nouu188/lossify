import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { PrismaService } from './database/prisma.service';

jest.mock('./app.module', () => ({ AppModule: class {} }));
jest.mock('./app.setup', () => ({ configureApp: jest.fn() }));

describe('main', () => {
  const before = { env: process.env, umask: process.umask() };
  afterAll(() => {
    process.env = before.env;
    process.umask(before.umask);
    jest.restoreAllMocks();
  });

  it('listens on HOST, keeps new files private and warns about what is missing', async () => {
    process.env = {
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://club.example',
      DATABASE_URL: 'file:./club.db',
      GOOGLE_CLIENT_ID: '',
      PRIVACY_CONTACT: '',
      HOST: '127.0.0.9',
      PORT: '3999',
    };
    const warn = jest.spyOn(Logger, 'warn').mockImplementation();
    const listen = jest.fn();
    const started = new Promise((resolve) =>
      listen.mockImplementation(resolve),
    );
    let whenOutdated = () => {};
    const online = { onOutdated: (work: () => void) => (whenOutdated = work) };
    const close = jest.fn().mockResolvedValue(undefined);
    const get = (what: unknown) =>
      what === PrismaService ? { online } : undefined;
    jest
      .spyOn(NestFactory, 'create')
      .mockResolvedValue({ listen, get, close } as unknown as never);

    jest.requireActual('./main');
    await started;
    expect(listen).toHaveBeenCalledWith(3999, '127.0.0.9');
    expect(process.umask()).toBe(0o077);
    for (const name of ['GOOGLE_CLIENT_ID', 'PRIVACY_CONTACT'])
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(name),
        'Bootstrap',
      );

    // Its host starts it again: a newer Lossify has changed the tables and did not start.
    const error = jest.spyOn(Logger, 'error').mockImplementation();
    const ended = new Promise((resolve) =>
      jest.spyOn(process, 'exit').mockImplementation(resolve as never),
    );
    whenOutdated();
    expect(await ended).toBe(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
