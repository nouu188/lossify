import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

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
    jest
      .spyOn(NestFactory, 'create')
      .mockResolvedValue({ listen } as unknown as never);

    jest.requireActual('./main');
    await started;
    expect(listen).toHaveBeenCalledWith(3999, '127.0.0.9');
    expect(process.umask()).toBe(0o077);
    for (const name of ['GOOGLE_CLIENT_ID', 'PRIVACY_CONTACT'])
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(name),
        'Bootstrap',
      );
  });
});
