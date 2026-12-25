import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { z } from 'zod';
import { OUTBOUND_MAX_BYTES, OutboundClient } from './outbound.client';
import type { Ask, Fetch } from './outbound.client';

describe('OutboundClient', () => {
  const url = new URL('https://api.test/thing');
  const schema = z.object({ ok: z.boolean() });
  const clientFor = (fetch: Fetch) => new OutboundClient(fetch);

  afterEach(() => jest.restoreAllMocks());

  it('asks without following redirects and without saying who we are', async () => {
    const fetch = jest.fn<Promise<Response>, Parameters<Fetch>>(() =>
      Promise.resolve(Response.json({ ok: true, extra: 1 })),
    );
    await expect(clientFor(fetch).getJson(url, schema)).resolves.toEqual({
      ok: true,
    });
    const init = fetch.mock.calls[0][1];
    expect(init?.redirect).toBe('error');
    const headers = new Headers(init?.headers);
    expect(headers.get('user-agent')).not.toMatch(/lossify/i);
    expect(headers.has('cookie')).toBe(false);
  });

  it('takes the headers of a caller along, beside its own', async () => {
    const fetch = jest.fn<Promise<Response>, Parameters<Fetch>>(() =>
      Promise.resolve(Response.json({ ok: true })),
    );
    const headers = { 'X-Goog-Api-Key': 'secret' };
    await clientFor(fetch).getJson(url, schema, { headers });
    const [asked, init] = fetch.mock.calls[0];
    expect(asked).toBe(url);
    expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
      accept: 'application/json',
      'user-agent': expect.any(String) as string,
      'x-goog-api-key': 'secret',
    });
  });

  // The real fetch against a server on this machine: fakes cannot show what a socket does.
  describe('with a real connection', () => {
    const server = createServer((req, res) => {
      if (req.url === '/moved') {
        res.writeHead(302, { location: '/thing' }).end();
      } else if (req.url === '/stalls') {
        res.write('{"ok":');
      } else if (req.url === '/breaks') {
        res.write('{"ok":', () => res.destroy());
      } else {
        res.end('{"ok":true}');
      }
    });
    const at = (path: string) => {
      const { port } = server.address() as AddressInfo;
      return new URL(`http://127.0.0.1:${port}${path}`);
    };

    beforeAll(async () => {
      await once(server.listen(0, '127.0.0.1'), 'listening');
    });
    afterAll(() => {
      server.close();
      server.closeAllConnections();
    });

    it('refuses a redirect, even to the same host', async () => {
      const client = clientFor(fetch);
      await expect(client.getJson(at('/thing'), schema)).resolves.toEqual({
        ok: true,
      });
      await expect(client.getJson(at('/moved'), schema)).rejects.toMatchObject({
        message: '127.0.0.1 failed: TypeError',
        status: undefined,
      });
    });

    it('gives up after 3 seconds, also halfway through an answer', async () => {
      // The real signal, only sooner.
      const timeout = AbortSignal.timeout.bind(AbortSignal);
      const spy = jest
        .spyOn(AbortSignal, 'timeout')
        .mockImplementation(() => timeout(200));
      await expect(
        clientFor(fetch).getJson(at('/stalls'), schema),
      ).rejects.toMatchObject({
        message: '127.0.0.1 failed: TimeoutError',
        // It began well. For the caller it is as if nothing had come.
        status: undefined,
      });
      expect(spy).toHaveBeenCalledWith(3_000);
    });

    it('takes an answer that breaks off for none', async () => {
      await expect(
        clientFor(fetch).getJson(at('/breaks'), schema),
      ).rejects.toMatchObject({
        message: '127.0.0.1 failed: TypeError',
        status: undefined,
      });
    });

    it('waits as long as the caller says', async () => {
      const client = clientFor(fetch);
      const spy = jest.spyOn(AbortSignal, 'timeout');
      const ask = (how: Ask) => client.getJson(at('/stalls'), schema, how);
      await expect(ask({ timeoutMs: 50 })).rejects.toMatchObject({
        message: '127.0.0.1 failed: TimeoutError',
      });
      expect(spy).toHaveBeenLastCalledWith(50);
      // For several calls together: it ends this one, although its own 3 seconds are not over.
      const signal = AbortSignal.timeout(50);
      await expect(ask({ signal })).rejects.toMatchObject({
        message: '127.0.0.1 failed: TimeoutError',
      });
      expect(spy).toHaveBeenLastCalledWith(3_000);
    });
  });

  it('checks the status before reading, so a plain-text error is fine', async () => {
    const client = clientFor(() =>
      Promise.resolve(new Response('Bad Request', { status: 400 })),
    );
    await expect(client.getJson(url, schema)).rejects.toMatchObject({
      message: 'api.test answered 400',
      status: 400,
    });
  });

  it('stops reading an answer that is too large', async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 100_000;
        controller.enqueue(new Uint8Array(100_000));
      },
    });
    const client = clientFor(() => Promise.resolve(new Response(endless)));
    await expect(client.getJson(url, schema)).rejects.toThrow(
      'api.test failed: RangeError',
    );
    expect(sent).toBeLessThan(OUTBOUND_MAX_BYTES * 1.5);
  });

  it.each([
    ['not JSON', '<html>', 'SyntaxError'],
    ['another shape', '{"ok":"yes"}', 'ZodError'],
  ])('refuses an answer that is %s', async (_name, body, reason) => {
    const client = clientFor(() => Promise.resolve(new Response(body)));
    await expect(client.getJson(url, schema)).rejects.toMatchObject({
      message: `api.test failed: ${reason}`,
      // There was an answer: the service is not silent.
      status: 200,
    });
  });
});
